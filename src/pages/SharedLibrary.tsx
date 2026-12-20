import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowsLeftRight, faCheck, faGamepad, faGripLines, faList, faPlus, faSliders, faStar, faTableCells,
  faTrophy, faUserCheck, faUserPlus,
} from '@fortawesome/free-solid-svg-icons';
import { useAuth } from '../hooks/useAuth';
import { useSEO } from '../hooks/useSEO';
import { useToast } from '../contexts/ToastContext';
import type { GameEntry, Format, Platform, GameStatus } from '../types';
import {
  getFollowers, getSharedUserProfile, getShareProfile, isFollowing, loadGamesWithStatus, loadSharedGames, saveGame,
} from '../services/database';
import { AddFriendModal } from '../components/AddFriendModal';
import { ShareLibraryModal, SocialAvatar } from '../components/ShareLibraryModal';
import { GameCover, GameDetailsModal } from '../components/GameDetailsModal';
import { ModalOverlay } from '../components/ModalOverlay';
import { SegmentedControl } from '../components/SegmentedControl';
import './SharedLibrary.css';

const statuses: GameStatus[] = ['Owned', 'Wishlist', 'Borrowed', 'Lent', 'Sold'];
const platforms: Platform[] = ['Nintendo Switch', 'Nintendo Switch 2'];
const formats: Format[] = ['Physical', 'Digital'];

interface SharedCollection {
  displayName: string;
  avatarUrl: string;
  games: GameEntry[];
}

export function SharedLibrary() {
  const { shareId = '' } = useParams();
  const { user } = useAuth();
  return <SharedCollectionView key={`${shareId}:${user?.id}`} shareId={shareId} userId={user?.id} />;
}

function SharedCollectionView({ shareId, userId }: { shareId: string; userId?: string }) {
  const [library, setLibrary] = useState<SharedCollection | null>();
  const [mine, setMine] = useState<GameEntry[] | null>();
  const [myShareId, setMyShareId] = useState<string | null>();
  const [following, setFollowing] = useState(false);
  const [followsMe, setFollowsMe] = useState(false);
  const [dialog, setDialog] = useState<'share' | 'follow' | GameEntry | null>(null);
  const [revision, setRevision] = useState(0);

  useSEO({
    title: library ? `${library.displayName}’s Switch Library - ${library.games.length} Games` : 'Shared Switch Library',
    description: library
      ? `Browse ${library.displayName}’s ${library.games.length} Nintendo Switch games and compare libraries.`
      : 'View a shared Nintendo Switch game collection',
    url: `https://myswitchlibrary.com/shared/${shareId}`,
    type: 'profile',
  });

  useEffect(() => {
    let current = true;
    const options = { throwOnError: true };
    Promise.all([getSharedUserProfile(shareId, options), loadSharedGames(shareId, options)])
      .then(([profile, games]) => {
        if (current) setLibrary(profile && { ...profile, displayName: profile.displayName || 'Anonymous', games });
      })
      .catch(() => { if (current) setLibrary(null); });
    if (userId) {
      getShareProfile(userId).then(profile => {
        if (current) setMyShareId(profile?.enabled ? profile.shareId : null);
      }).catch(() => { if (current) setMyShareId(null); });
    }
    function refreshSharing() {
      setRevision(previous => previous + 1);
    }
    window.addEventListener('library-sharing-changed', refreshSharing);
    return () => {
      current = false;
      window.removeEventListener('library-sharing-changed', refreshSharing);
    };
  }, [shareId, userId, revision]);

  // Don't hold up the public collection while fetching the visitor's library and followers.
  useEffect(() => {
    if (!userId) return;
    let current = true;
    loadGamesWithStatus(userId).then(({ games, source }) => {
      if (current) setMine(source === 'fresh' ? games : null);
    }).catch(() => { if (current) setMine(null); });
    isFollowing(userId, shareId).then(result => {
      if (current) setFollowing(result);
    }).catch(() => {});
    getFollowers(userId).then(list => {
      if (current) setFollowsMe(list.some(person => person.followerShareId === shareId));
    }).catch(() => {});
    return () => { current = false; };
  }, [shareId, userId]);

  const entries = useMemo(() => {
    const ids = new Map<number, GameEntry>();
    const titles = new Map<string, GameEntry>();
    for (const game of mine ?? []) {
      const title = game.title.toLowerCase();
      if (!titles.has(title) || game.status === 'Owned') titles.set(title, game);
      if (game.thegamesdbId && (!ids.has(game.thegamesdbId) || game.status === 'Owned')) {
        ids.set(game.thegamesdbId, game);
      }
    }
    return library?.games.map(game => ({
      game,
      mine: game.thegamesdbId ? ids.get(game.thegamesdbId) : titles.get(game.title.toLowerCase()),
    })) ?? [];
  }, [library, mine]);

  if (library === undefined) return <p role="status">Loading shared library…</p>;
  if (!library) return (
    <div className="social-empty">
      <h1>Library unavailable</h1>
      <p role="alert">Check the link. The owner may have stopped sharing.</p>
      <Link to="/" className="social-button">Go home</Link>
    </div>
  );

  const { games, displayName, avatarUrl } = library;
  const physical = games.filter(game => game.format === 'Physical').length;
  const close = () => setDialog(null);
  const isOwner = myShareId === shareId;
  return (
    <div className="social-page shared-library">
      <header className="social-heading">
        <div className="shared-owner">
          <SocialAvatar name={displayName} src={avatarUrl} />
          <div>
            <span className="eyebrow">{isOwner ? 'Public preview' : 'Shared library'}</span>
            <h1>{displayName}’s library</h1>
          </div>
        </div>
        {userId && (myShareId || following) && !isOwner && (
          <div className="social-actions">
            {following ? (
              <Link to="/friends" className="social-button"><FontAwesomeIcon icon={faUserCheck} /> Following</Link>
            ) : (
              <button className="social-button" onClick={() => setDialog('follow')}>
                <FontAwesomeIcon icon={faUserPlus} /> {followsMe ? 'Follow back' : 'Follow'}
              </button>
            )}
            {myShareId && (
              <Link to={`/compare/${myShareId}/${shareId}`} className="social-button social-primary">
                <FontAwesomeIcon icon={faArrowsLeftRight} /> Compare libraries
              </Link>
            )}
          </div>
        )}
      </header>

      <div className="shared-counts">
        <span><strong>{games.length}</strong> {games.length === 1 ? 'game' : 'games'}</span>
        <span><strong>{games.filter(game => game.completed).length}</strong> completed</span>
        <span><strong>{physical}</strong> physical</span>
        <span><strong>{games.length - physical}</strong> digital</span>
        {followsMe && !isOwner && <span>Follows you</span>}
      </div>

      {!userId ? (
        <aside className="social-notice shared-invite">
          <strong>Build your own library, follow friends and compare games.</strong>
          <div className="social-actions">
            <Link className="social-button" to="/auth">Log in</Link>
            <Link className="social-button social-primary" to="/auth">Sign up free</Link>
          </div>
        </aside>
      ) : myShareId === null && (
        <aside className="social-notice shared-invite">
          Share your own library to follow friends and compare collections.
          <button className="social-button" onClick={() => setDialog('share')}>Enable sharing</button>
        </aside>
      )}
      {mine === null && <p role="status">Could not check your collection. Refresh to add games.</p>}
      <GameShelf entries={entries} emptyMessage="This library is empty"
        onAdd={mine && myShareId !== undefined && !isOwner ? game => setDialog(game) : undefined} />

      {dialog === 'follow' && myShareId && userId && !isOwner && (
        <AddFriendModal onClose={close} onAdd={async () => {
          const result = await isFollowing(userId, shareId);
          if (navigator.onLine) setFollowing(result);
        }}
          prefilledShareId={shareId} prefilledNickname={displayName} />
      )}
      {dialog === 'share' && userId && <ShareLibraryModal userId={userId} onClose={close} />}
      {dialog && typeof dialog === 'object' && userId && mine && (
        <QuickAdd game={dialog} games={mine} userId={userId} onClose={close}
          onSaved={saved => setMine(current => [...(current ?? []), saved])} />
      )}
    </div>
  );
}

interface ShelfEntry {
  game: GameEntry;
  mine?: GameEntry;
  matches?: GameEntry[];
}

interface ShelfProps {
  entries: ShelfEntry[];
  emptyMessage: string;
  owner?: string;
  otherOwner?: string;
  onAdd?: (game: GameEntry) => void;
}

const initialFilters = { query: '', platform: '', format: '', status: '', progress: '', collection: '' };

export function GameShelf({ entries, emptyMessage, owner, otherOwner, onAdd }: ShelfProps) {
  const [view, setView] = useState<'grid' | 'compact' | 'list'>('grid');
  const [sort, setSort] = useState('title_asc');
  const [filters, setFilters] = useState(initialFilters);
  const [expanded, setExpanded] = useState(false);
  const [details, setDetails] = useState<number | null>(null);
  const count = Object.values(filters).filter(Boolean).length - Number(!!filters.query);
  const narrowed = !!filters.query || count > 0;
  const update = (field: keyof typeof filters, value: string) => setFilters({ ...filters, [field]: value });

  const results = useMemo(() => {
    const { query, platform, format, status, progress, collection } = filters;
    const term = query.trim().toLowerCase();
    const matchesFilters = (game: GameEntry) =>
      game.title.toLowerCase().includes(term) &&
      (!platform || game.platform === platform) &&
      (!format || game.format === format) &&
      (!status || (game.status || 'Owned') === status) &&
      (!progress || (progress === 'favorites' ? game.isFavorite : game.completed));

    return entries.filter(({ game, matches, mine }) => {
      if (collection === 'mine' && !mine) return false;
      if (collection === 'new' && mine) return false;
      if (collection === 'owned' && (!mine || (mine.status || 'Owned') !== 'Owned')) return false;
      return matchesFilters(game) || matches?.some(matchesFilters);
    }).sort(({ game: a }, { game: b }) => {
      if (sort === 'added_newest') return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      if (sort === 'title_desc') return b.title.localeCompare(a.title);
      if (sort === 'platform' || sort === 'format') return a[sort].localeCompare(b[sort]) || a.title.localeCompare(b.title);
      return a.title.localeCompare(b.title);
    });
  }, [filters, entries, sort]);

  if (!entries.length && !owner) return <div className="social-empty"><h2>{emptyMessage}</h2></div>;
  return (
    <>
      <div className="social-tools">
        <label className="social-field">
          Search games
          <input type="search" placeholder="Game title" value={filters.query} onChange={e => update('query', e.target.value)} />
        </label>
        <label className="social-field">
          Sort by
          <select value={sort} onChange={e => setSort(e.target.value)}>
            <option value="title_asc">Title A–Z</option>
            <option value="title_desc">Title Z–A</option>
            <option value="added_newest">Recently added</option>
            <option value="platform">Platform</option>
            <option value="format">Format</option>
          </select>
        </label>
        <button className="social-button" aria-expanded={expanded} aria-controls="social-filters"
          onClick={() => setExpanded(!expanded)}>
          <FontAwesomeIcon icon={faSliders} /> Filters{count > 0 && ` (${count})`}
        </button>
        <SegmentedControl
          options={[
            { value: 'grid', label: 'Grid view', icon: <FontAwesomeIcon icon={faTableCells} /> },
            { value: 'list', label: 'List view', icon: <FontAwesomeIcon icon={faList} /> },
            { value: 'compact', label: 'Compact view', icon: <FontAwesomeIcon icon={faGripLines} /> },
          ]}
          value={view} onChange={setView} ariaLabel="View mode" variant="buttons" iconOnly
        />
        <div className="social-filters" id="social-filters" hidden={!expanded}>
          <label className="social-field">
            Platform
            <select value={filters.platform} onChange={e => update('platform', e.target.value)}>
              <option value="">All platforms</option>
              {platforms.map(value => <option key={value} value={value}>{value.replace('Nintendo ', '')}</option>)}
            </select>
          </label>
          <label className="social-field">
            Format
            <select value={filters.format} onChange={e => update('format', e.target.value)}>
              <option value="">All formats</option>
              {formats.map(value => <option key={value}>{value}</option>)}
            </select>
          </label>
          <label className="social-field">
            Status
            <select value={filters.status} onChange={e => update('status', e.target.value)}>
              <option value="">All statuses</option>
              {statuses.map(value => <option key={value}>{value}</option>)}
            </select>
          </label>
          <label className="social-field">
            Highlights
            <select value={filters.progress} onChange={e => update('progress', e.target.value)}>
              <option value="">All games</option>
              <option value="favorites">Favorites</option>
              <option value="completed">Completed</option>
            </select>
          </label>
        </div>
      </div>
      <div className="social-results">
        {onAdd && (
          <label className="social-field social-ownership">
            My library
            <select value={filters.collection} onChange={e => update('collection', e.target.value)}>
              <option value="">All games</option>
              <option value="new">Missing from mine</option>
              <option value="mine">In my library</option>
              <option value="owned">Owned by me</option>
            </select>
          </label>
        )}
        <span role="status">{results.length} of {entries.length} {entries.length === 1 ? 'game' : 'games'}</span>
        {narrowed && <button className="social-button" onClick={() => setFilters(initialFilters)}>Clear filters</button>}
      </div>
      {!results.length ? (
        <div className="social-empty">
          <FontAwesomeIcon icon={faGamepad} />
          <h2>{entries.length ? 'No matching games' : emptyMessage}</h2>
          {entries.length > 0 && <p>Try a different title or clear the filters.</p>}
        </div>
      ) : (
        <div className={`social-shelf social-${view}`}>
          {results.map(({ game, matches, mine }) => {
            const id = game.thegamesdbId || matches?.find(other => other.thegamesdbId)?.thegamesdbId;
            return (
              <article className="social-item" key={game.id}>
                <GameCover lazy src={game.coverUrl} fallback={matches?.find(other => other.coverUrl)?.coverUrl} />
                <div className="social-info">
                  <h2>
                    {id ? (
                      <button className="social-details" onClick={() => setDetails(id)} aria-label={`${game.title} details`}>
                        {game.title}
                      </button>
                    ) : game.title}
                  </h2>
                  <GameFacts game={game} owner={owner} />
                  {matches?.map(other => <GameFacts key={other.id} game={other} owner={otherOwner} />)}
                  {view === 'list' && !owner && (
                    <div className="social-dates">
                      {game.purchaseDate && <span>Purchased: {game.purchaseDate.slice(0, 10)}</span>}
                      {game.completedDate && <span>Completed: {game.completedDate.slice(0, 10)}</span>}
                    </div>
                  )}
                </div>
                {onAdd && (mine ? (
                  <div className="social-mine"><FontAwesomeIcon icon={faCheck} /> My library · {mine.status || 'Owned'}</div>
                ) : (
                  <button className="social-button social-add" aria-label={`Add ${game.title} to my library`} onClick={() => onAdd(game)}>
                    <FontAwesomeIcon icon={faPlus} /> Add
                  </button>
                ))}
              </article>
            );
          })}
        </div>
      )}
      {details && <GameDetailsModal gameId={details} onClose={() => setDetails(null)} />}
    </>
  );
}

function GameFacts({ game, owner }: { game: GameEntry; owner?: string }) {
  return (
    <div className="social-facts">
      {owner && <strong>{owner}</strong>}
      <span className="social-status" data-status={game.status}>{game.status || 'Owned'}</span>
      <span>{game.platform.replace('Nintendo ', '')}</span>
      <span>{game.format}</span>
      {game.isFavorite && <span role="img" aria-label="Favorite" title="Favorite"><FontAwesomeIcon icon={faStar} /></span>}
      {game.completed && <span role="img" aria-label="Completed" title="Completed"><FontAwesomeIcon icon={faTrophy} /></span>}
    </div>
  );
}

interface QuickAddProps {
  game: GameEntry;
  games: GameEntry[];
  userId: string;
  onSaved: (saved: GameEntry) => void;
  onClose: () => void;
}

function QuickAdd({ game, games, userId, onSaved, onClose }: QuickAddProps) {
  const toast = useToast();
  const [platform, setPlatform] = useState<Platform>(game.platform);
  const [format, setFormat] = useState<Format>('Physical');
  const [status, setStatus] = useState<GameStatus>('Owned');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  async function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (saving || !navigator.onLine) return;
    setSaving(true);
    setError(false);
    const now = new Date().toISOString();
    const saved = await saveGame({
      id: crypto.randomUUID(), userId, title: game.title, thegamesdbId: game.thegamesdbId, coverUrl: game.coverUrl,
      platform, format, status, createdAt: now, updatedAt: now,
    }, games, true);
    if (!navigator.onLine) return;
    if (saved) onSaved(saved);
    if (!form.isConnected) return;
    if (saved) {
      toast.success('Added to your library');
      onClose();
    } else {
      setError(true);
      setSaving(false);
    }
  }

  return (
    <ModalOverlay onClose={onClose} aria-labelledby="shared-add-title">
      <div className="modal social-dialog">
        <header className="modal-header">
          <h2 id="shared-add-title">Add to my library</h2>
          <button onClick={onClose} className="modal-close" aria-label="Close">×</button>
        </header>
        <form onSubmit={add} className="modal-form">
          <div className="social-dialog-row"><GameCover src={game.coverUrl} /><strong>{game.title}</strong></div>
          <div className="form-group">
            <label htmlFor="add-platform">Platform</label>
            <select id="add-platform" value={platform} disabled={saving} onChange={e => setPlatform(e.target.value as Platform)}>
              {platforms.map(value => <option key={value}>{value}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="add-status">Status</label>
            <select id="add-status" value={status} disabled={saving} onChange={e => setStatus(e.target.value as GameStatus)}>
              {statuses.map(value => <option key={value}>{value}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="add-format">Format</label>
            <select id="add-format" value={format} disabled={saving} onChange={e => setFormat(e.target.value as Format)}>
              {formats.map(value => <option key={value}>{value}</option>)}
            </select>
          </div>
          {error && <p role="alert">Unable to save this game. Please try again.</p>}
          <div className="modal-actions">
            <button className="btn-cancel" type="button" onClick={onClose}>Cancel</button>
            <button className="btn-submit" disabled={saving}>{saving ? 'Adding…' : 'Add to library'}</button>
          </div>
        </form>
      </div>
    </ModalOverlay>
  );
}
