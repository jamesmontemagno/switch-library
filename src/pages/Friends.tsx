import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowsLeftRight, faBookOpen, faLink, faPenToSquare, faRotate, faUserGroup, faUserMinus, faUserPlus,
} from '@fortawesome/free-solid-svg-icons';
import { useAuth } from '../hooks/useAuth';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePreferences, type UserPreferences } from '../hooks/usePreferences';
import { useSEO } from '../hooks/useSEO';
import { useToast } from '../contexts/ToastContext';
import { followUser, getFollowers, getFollowing, getShareProfile } from '../services/database';
import {
  cacheFriendsData, cacheFollowersData, getOfflineCacheSession, loadCachedFriendsData, loadCachedFollowersData,
} from '../services/offlineCache';
import { logger } from '../services/logger';
import type { FriendWithDetails, FollowerEntry } from '../types';
import { AddFriendModal } from '../components/AddFriendModal';
import { RemoveFriendModal } from '../components/RemoveFriendModal';
import { EditNicknameModal } from '../components/EditNicknameModal';
import { ShareLibraryModal, SocialAvatar } from '../components/ShareLibraryModal';
import { SegmentedControl } from '../components/SegmentedControl';
import './Friends.css';

type SortOption = NonNullable<UserPreferences['friends']>['sortBy'];
type Tab = 'following' | 'followers';
type Dialog = { type: 'add' | 'share' } | { type: 'edit' | 'remove'; friend: FriendWithDetails };
type Connection = FriendWithDetails | FollowerEntry;

function connectionName(person: Connection) {
  if ('friendShareId' in person) return person.nickname;
  return (person.followerShareId && person.profile?.displayName) || 'Anonymous';
}

export function Friends() {
  const { user } = useAuth();
  const online = useOnlineStatus();
  const [tab, setTab] = useState<Tab>('following');
  useSEO({
    title: 'Following - My Switch Library',
    description: 'Find friends, explore their Nintendo Switch collections and compare libraries.',
    url: 'https://myswitchlibrary.com/friends',
  });

  // A change of user or connection discards dialogs and any outstanding online requests.
  return user && <Connections key={`${user.id}:${online}`} userId={user.id} online={online} tab={tab} setTab={setTab} />;
}

interface ConnectionsProps {
  userId: string;
  online: boolean;
  tab: Tab;
  setTab: (tab: Tab) => void;
}

function Connections({ userId, online, tab, setTab }: ConnectionsProps) {
  const toast = useToast();
  const { preferences, updatePreferences } = usePreferences();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortOption>(preferences.friends?.sortBy ?? 'added_desc');
  const [following, setFollowing] = useState(() => loadCachedFriendsData(userId));
  const [followers, setFollowers] = useState(() => loadCachedFollowersData(userId));
  const [shareId, setShareId] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error' | 'offline'>(online ? 'loading' : 'offline');
  const [revision, setRevision] = useState(0);
  const [pending, setPending] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const mounted = useRef(false);

  function refresh() {
    if (!navigator.onLine) return;
    setState('loading');
    setRevision(current => current + 1);
  }

  useEffect(() => {
    if (!online) return;
    mounted.current = true;
    window.addEventListener('library-sharing-changed', refresh);
    return () => {
      mounted.current = false;
      window.removeEventListener('library-sharing-changed', refresh);
    };
  }, [online]);

  useEffect(() => {
    if (!online || !navigator.onLine) return;
    let current = true;
    const session = getOfflineCacheSession();
    const valid = () => current && navigator.onLine && session === getOfflineCacheSession();
    const options = { throwOnError: true };
    Promise.all([
      getFollowing(userId, options),
      getFollowers(userId, options),
      getShareProfile(userId, options),
    ]).then(([list, audience, profile]) => {
      if (!valid()) return;
      setFollowing(list);
      setFollowers(audience);
      setShareId(profile?.enabled ? profile.shareId : null);
      cacheFriendsData(userId, list);
      cacheFollowersData(userId, audience);
      setState('ready');
    }).catch(error => {
      if (!valid()) return;
      logger.error('Could not refresh connections', error);
      setState('error');
    });
    return () => { current = false; };
  }, [userId, online, revision]);

  async function followBack(person: FollowerEntry) {
    if (!navigator.onLine || !shareId || !person.followerShareId || pending) return;
    setPending(person.id);
    try {
      const name = connectionName(person);
      const result = await followUser(userId, person.followerShareId, name);
      if (!mounted.current || !navigator.onLine) return;
      if (result) {
        toast.success(`Now following ${name}`);
        refresh();
      } else {
        toast.error('Could not follow this library. Refresh and try again.');
      }
    } catch (error) {
      if (mounted.current && navigator.onLine) {
        toast.error(error instanceof Error ? error.message : 'Could not follow this library.');
      }
    } finally {
      if (mounted.current && navigator.onLine) setPending(null);
    }
  }

  const ready = state === 'ready';
  const list: Connection[] | null = tab === 'following' ? following : followers;
  const search = query.trim().toLowerCase();
  const results = (list ?? []).filter(person => connectionName(person).toLowerCase().includes(search))
    .sort((a, b) => {
      const direction = sort.endsWith('_asc') ? 1 : -1;
      if (sort.startsWith('added')) return direction * (Date.parse(a.addedAt) - Date.parse(b.addedAt));
      if (sort.startsWith('games')) return direction * (a.gameCount - b.gameCount);
      return direction * connectionName(a).localeCompare(connectionName(b));
    });
  const close = () => setDialog(null);
  const saved = () => {
    close();
    refresh();
  };

  return (
    <div className="social-page friends-page">
      <header className="social-heading">
        <div>
          <span className="eyebrow">Community</span>
          <h1>Friends</h1>
        </div>
        {online && (
          <div className="social-actions">
            <button className="social-button" onClick={refresh} disabled={state === 'loading'} aria-label="Refresh friends" title="Refresh friends">
              <FontAwesomeIcon icon={faRotate} />
            </button>
            <button className={`social-button ${ready && !shareId ? 'social-primary' : ''}`} onClick={() => setDialog({ type: 'share' })}>
              <FontAwesomeIcon icon={faLink} /> Share library
            </button>
            {ready && shareId && (
              <button className="social-button social-primary" onClick={() => setDialog({ type: 'add' })}>
                <FontAwesomeIcon icon={faUserPlus} /> Follow user
              </button>
            )}
          </div>
        )}
      </header>

      {!ready ? (
        <p className="social-notice" role="status">
          {state === 'loading' ? 'Refreshing friends…' : online ? 'Could not refresh friends. Try again.' : 'Offline · Read only.'}
          {list && ' Showing a saved list that may be out of date.'}
        </p>
      ) : !shareId && (
        <div className="social-notice">
          <strong>Your library is private.</strong> Select Share library to follow people and compare collections.
          You can hide your name and avatar.
        </div>
      )}

      <div className="friends-tools">
        <SegmentedControl
          options={[
            { value: 'following', label: 'Following', count: following?.length },
            { value: 'followers', label: 'Followers', count: followers?.length },
          ]}
          value={tab}
          onChange={value => { setTab(value); setQuery(''); }}
          ariaLabel="Friends"
        />
        {list && list.length > 0 && (
          <>
            <label className="social-field">
              Search {tab}
              <input type="search" value={query} placeholder={tab === 'following' ? 'Nickname' : 'Display name'}
                onChange={event => setQuery(event.target.value)} />
            </label>
            <label className="social-field">
              Sort by
              <select value={sort} onChange={event => {
                const sortBy = event.target.value as SortOption;
                setSort(sortBy);
                if (ready) updatePreferences({ friends: { sortBy } });
              }}>
                <option value="added_desc">Newest first</option>
                <option value="added_asc">Oldest first</option>
                <option value="nickname_asc">Name A–Z</option>
                <option value="nickname_desc">Name Z–A</option>
                <option value="games_desc">Most games</option>
                <option value="games_asc">Fewest games</option>
              </select>
            </label>
          </>
        )}
      </div>

      {!results.length ? (
        <div className="social-empty" role="status">
          <FontAwesomeIcon icon={faUserGroup} />
          {!list ? (
            state === 'loading' ? 'Loading…' : <h2>No saved {tab} list. Connect to refresh it.</h2>
          ) : list.length > 0 ? (
            <>
              <h2>No matches</h2>
              <button className="social-button" onClick={() => setQuery('')}>Clear search</button>
            </>
          ) : tab === 'following' ? (
            <>
              <h2>Not following anyone yet</h2>
              {ready && shareId && <p>Paste a friend’s share link in Follow user or follow them from their library.</p>}
            </>
          ) : (
            <>
              <h2>No followers yet</h2>
              {ready && <p>Send your library link to a friend to get started.</p>}
            </>
          )}
        </div>
      ) : (
        <ul className="friends-grid">
          {results.map(person => {
            const name = connectionName(person);
            const friend = 'friendShareId' in person;
            const target = friend ? person.friendShareId : person.followerShareId;
            const available = target && person.profile;
            const mutual = friend ? person.theyFollowYou : person.youFollowThem;
            return (
              <li className="friends-card" key={person.id}>
                <div className="friends-person">
                  <SocialAvatar name={name} src={online && available ? person.profile?.avatarUrl : undefined} />
                  <div>
                    <h2>{name}</h2>
                    <p>{available ? `${person.gameCount} ${person.gameCount === 1 ? 'game' : 'games'}` : 'Library unavailable'}</p>
                    {mutual && <strong>{friend ? 'Follows you' : 'You follow them'}</strong>}
                  </div>
                </div>
                {ready && (available || friend) && (
                  <div className="friends-controls">
                    {available && (
                      <>
                        <Link className="social-button" to={`/shared/${target}`} aria-label={`View ${name}’s library`}>
                          <FontAwesomeIcon icon={faBookOpen} /> View
                        </Link>
                        {shareId && shareId !== target && (
                          <Link className="social-button friends-compare" to={`/compare/${shareId}/${target}`} aria-label={`Compare with ${name}`}>
                            <FontAwesomeIcon icon={faArrowsLeftRight} /> Compare
                          </Link>
                        )}
                      </>
                    )}
                    {friend ? (
                      <>
                        <button className="social-button" onClick={() => setDialog({ type: 'edit', friend: person })}
                          aria-label={`Edit nickname for ${name}`} title="Edit nickname">
                          <FontAwesomeIcon icon={faPenToSquare} /> <span>Edit</span>
                        </button>
                        <button className="social-button" onClick={() => setDialog({ type: 'remove', friend: person })}
                          aria-label={`Unfollow ${name}`} title="Unfollow">
                          <FontAwesomeIcon icon={faUserMinus} /> <span>Unfollow</span>
                        </button>
                      </>
                    ) : shareId && !mutual && (
                      <button className="social-button social-primary" disabled={!!pending}
                        onClick={() => followBack(person)} aria-label={`Follow back ${name}`}>
                        {pending === person.id ? 'Following…' : 'Follow back'}
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {online && dialog?.type === 'share' && <ShareLibraryModal userId={userId} onClose={close} />}
      {ready && shareId && dialog?.type === 'add' && <AddFriendModal onClose={close} onAdd={saved} />}
      {ready && dialog?.type === 'edit' && (
        <EditNicknameModal friendId={dialog.friend.id} currentNickname={dialog.friend.nickname} onClose={close} onUpdate={saved} />
      )}
      {ready && dialog?.type === 'remove' && (
        <RemoveFriendModal friendId={dialog.friend.id} friendNickname={dialog.friend.nickname} onClose={close} onRemove={saved} />
      )}
    </div>
  );
}
