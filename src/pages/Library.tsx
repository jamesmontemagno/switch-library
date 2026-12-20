import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faStore, faBox, faCartShopping, faCheck, faCloud, faDollarSign, faEllipsis, faGamepad,
  faGripLines, faHandHoldingHand, faHandshake, faHeart, faList, faMagnifyingGlass,
  faPenToSquare, faPlus, faSliders, faStar, faTableCells, faTrash, faTrophy, faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { Button } from '../components/Button';
import { EditGameModal } from '../components/EditGameModal';
import { ModalOverlay } from '../components/ModalOverlay';
import { SegmentedControl } from '../components/SegmentedControl';
import { ShareLibraryModal } from '../components/ShareLibraryModal';
import { SharePromptBanner } from '../components/SharePromptBanner';
import { useAuth } from '../hooks/useAuth';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePreferences, type UserPreferences } from '../hooks/usePreferences';
import { useSEO } from '../hooks/useSEO';
import { deleteGame, getShareProfile, loadGamesWithStatus, saveGame } from '../services/database';
import { loadCachedLibraryData } from '../services/offlineCache';
import { logger } from '../services/logger';
import type { GameEntry, GameStatus } from '../types';
import { coverImageUrl } from '../utils/coverImageUrl';
import './Library.css';

type Preferences = NonNullable<UserPreferences['library']>;
type Collection = Awaited<ReturnType<typeof loadGamesWithStatus>>;
type Action = { game: GameEntry; mode: 'manage' | 'edit' | 'delete' };

const statusIcons = {
  Owned: faCheck, Wishlist: faHeart, Borrowed: faHandHoldingHand, Lent: faHandshake, Sold: faDollarSign,
};
const sortLabels = {
  added_newest: 'Recently added', added_oldest: 'First added',
  title_asc: 'Title A–Z', title_desc: 'Title Z–A',
  purchase_newest: 'Newest purchase', purchase_oldest: 'Oldest purchase',
  platform: 'Platform', format: 'Format',
  completed_first: 'Completed first', not_completed_first: 'Unfinished first',
};
const views = [
  { value: 'grid', label: 'Grid view', icon: <FontAwesomeIcon icon={faTableCells} /> },
  { value: 'list', label: 'List view', icon: <FontAwesomeIcon icon={faList} /> },
  { value: 'compact', label: 'Compact view', icon: <FontAwesomeIcon icon={faGripLines} /> },
] satisfies { value: Preferences['viewMode']; label: string; icon: React.ReactNode }[];

function compare(a: GameEntry, b: GameEntry, by: Preferences['sortBy']) {
  switch (by) {
    case 'title_asc': return a.title.localeCompare(b.title);
    case 'title_desc': return b.title.localeCompare(a.title);
    case 'added_newest': return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    case 'added_oldest': return Date.parse(a.createdAt) - Date.parse(b.createdAt);
    case 'purchase_newest':
    case 'purchase_oldest':
      if (!a.purchaseDate || !b.purchaseDate) return Number(!!b.purchaseDate) - Number(!!a.purchaseDate);
      return a.purchaseDate.localeCompare(b.purchaseDate) * (by === 'purchase_newest' ? -1 : 1);
    case 'platform': return a.platform.localeCompare(b.platform);
    case 'format': return a.format.localeCompare(b.format);
    case 'completed_first': return Number(!!b.completed) - Number(!!a.completed);
    case 'not_completed_first': return Number(!!a.completed) - Number(!!b.completed);
  }
}

function normalize(title: string) {
  return title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function Library() {
  const { user } = useAuth();
  const userId = user?.id;
  const isOnline = useOnlineStatus();
  const navigate = useNavigate();
  const { key } = useLocation();
  const [params, setParams] = useSearchParams();
  const lookup = params.get('lookup') === '1';
  const { preferences, updatePreferences } = usePreferences();
  const library = preferences.library!;
  const {
    filterPlatform = 'all', filterFormat = 'all', filterCompleted = 'all',
    filterFavorite = 'all', sortBy = 'added_newest', viewMode = 'grid',
  } = library;
  const [status, setStatus] = useState<GameStatus | 'all'>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [query, setQuery] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const [collection, setCollection] = useState<Collection | null>(() => {
    const games = userId && loadCachedLibraryData(userId);
    return games ? { games, source: 'cache' } : null;
  });
  const [retry, setRetry] = useState(0);
  const [action, setAction] = useState<Action | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [suggestSharing, setSuggestSharing] = useState(false);
  const canWrite = isOnline && !lookup && collection?.source === 'fresh';

  useSEO({
    title: `${lookup ? 'Store mode' : 'My Library'} - My Switch Library`,
    description: 'Check ownership and organize your physical and digital games for Nintendo Switch and Switch 2.',
    url: 'https://myswitchlibrary.com/library',
  });

  useEffect(() => {
    if (!userId) return;
    let active = true;
    loadGamesWithStatus(userId).then(result => {
      if (!active) return;
      setCollection(result);
      if (result.source !== 'fresh') {
        setAction(null);
        setSharing(false);
      }
    });
    function checkSharing() {
      if (!isOnline || !userId) return;
      getShareProfile(userId).then(profile => {
        if (active) setSuggestSharing(!profile?.enabled && localStorage.getItem('dismissedSharePrompt') !== 'true');
      }).catch(error => logger.error('Could not check sharing settings', error));
    }
    checkSharing();
    window.addEventListener('library-sharing-changed', checkSharing);
    return () => {
      active = false;
      window.removeEventListener('library-sharing-changed', checkSharing);
    };
  }, [userId, isOnline, retry]);

  const searchable = !!collection?.games.length;
  useEffect(() => {
    if (lookup) input.current?.focus();
  }, [lookup, key, searchable]);

  function change(updates: Partial<Preferences>) {
    updatePreferences({ library: { ...library, ...updates } });
  }

  function clearFilters() {
    setStatus('all');
    change({ filterPlatform: 'all', filterFormat: 'all', filterCompleted: 'all', filterFavorite: 'all' });
  }

  const filterCount = [filterPlatform, filterFormat, filterCompleted, filterFavorite, status]
    .filter(value => value !== 'all').length;
  const results = useMemo(() => {
    const words = normalize(query.trim()).split(/\s+/);
    return collection?.games.filter(game => {
      const title = normalize(game.title);
      if (!words.every(word => title.includes(word))) return false;
      // Store lookups must never hide a copy behind saved shelf filters.
      return lookup || (
        (status === 'all' || game.status === status) &&
        (filterPlatform === 'all' || game.platform === filterPlatform) &&
        (filterFormat === 'all' || game.format === filterFormat) &&
        (filterCompleted === 'all' || !!game.completed === (filterCompleted === 'completed')) &&
        (filterFavorite === 'all' || !!game.isFavorite === (filterFavorite === 'favorites_only'))
      );
    }).sort((a, b) => compare(a, b, lookup ? 'title_asc' : sortBy)) ?? [];
  }, [collection, query, lookup, status, filterPlatform, filterFormat, filterCompleted, filterFavorite, sortBy]);

  async function edit(entry: GameEntry) {
    if (!canWrite || !collection) return;
    const updated = await saveGame(entry, collection.games);
    if (!updated) throw new Error('Could not save game');
    setCollection({ ...collection, games: collection.games.map(game => game.id === updated.id ? updated : game) });
    setAction(null);
  }

  async function remove(entry: GameEntry) {
    if (!canWrite || deleting || !collection) return;
    setDeleting(true);
    const deleted = await deleteGame(entry.id, entry.userId);
    setDeleting(false);
    if (!deleted) return setDeleteError(true);
    setCollection({ ...collection, games: collection.games.filter(game => game.id !== entry.id) });
    setAction(null);
  }

  if (!collection) return <p className="loading-container" role="status">Loading your library…</p>;
  const { games, source } = collection;
  const switch2 = games.filter(game => game.platform === 'Nintendo Switch 2').length;
  const visibleView = lookup ? 'compact' : viewMode;
  const showCounts = lookup || filterCount > 0 || query.trim();

  return (
    <div className="collection">
      <header className="collection-heading">
        <h1>{lookup ? 'Store mode' : 'My library'}</h1>
        <div className="collection-actions">
          <Button variant="secondary" title={lookup ? 'Exit store mode' : 'Store mode: check ownership across all games'}
            icon={<FontAwesomeIcon icon={lookup ? faXmark : faStore} />}
            onClick={() => setParams(lookup ? {} : { lookup: '1' }, { replace: true })}>
            {lookup ? 'Exit' : 'Store mode'}
          </Button>
          {canWrite && (
            <Button icon={<FontAwesomeIcon icon={faPlus} />} onClick={() => navigate('/search')}>Add<span> game</span></Button>
          )}
        </div>
        {lookup ? (
          <p>Check every copy, regardless of filters. Read-only.</p>
        ) : source !== 'missing' && (
          <p className="collection-counts">
            <strong>{games.length} {games.length === 1 ? 'game' : 'games'}</strong>
            <span>{games.length - switch2} Switch</span>
            <span>{switch2} Switch 2</span>
            <span>{games.filter(game => game.completed).length} completed</span>
          </p>
        )}
      </header>

      {source !== 'fresh' && (isOnline || source === 'missing') && (
        <div role="status" className="collection-notice">
          {source === 'missing' ? 'No saved collection available. Connect to load your games.'
            : 'Showing a saved copy. It may be out of date.'}
          {isOnline && <Button variant="secondary" size="sm" onClick={() => setRetry(retry + 1)}>Refresh</Button>}
        </div>
      )}
      {source !== 'missing' && games.length > 0 && (
        <>
          <div className="collection-tools">
            <div className="collection-search">
              <FontAwesomeIcon icon={faMagnifyingGlass} />
              <input ref={input} type="search" value={query} onChange={e => setQuery(e.target.value)}
                placeholder={lookup ? 'Check a title across all games' : 'Search my library'}
                aria-label={lookup ? 'Check a title across all games' : 'Search my library'} />
            </div>
            {!lookup && (
              <>
                <Button variant="secondary" icon={<FontAwesomeIcon icon={faSliders} />}
                  aria-controls="shelf-filters" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>
                  Filters{filterCount > 0 && ` (${filterCount})`}
                </Button>
                <select aria-label="Sort by" value={sortBy} onChange={e => change({ sortBy: e.target.value as Preferences['sortBy'] })}>
                  {Object.entries(sortLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
                <SegmentedControl options={views} value={viewMode} onChange={view => change({ viewMode: view })}
                  ariaLabel="View mode" variant="buttons" size="sm" iconOnly />
              </>
            )}
          </div>
          {!lookup && (
            <div className="collection-filters" id="shelf-filters" hidden={!filtersOpen}>
              <label htmlFor="library-status">Status
                <select id="library-status" value={status} onChange={e => setStatus(e.target.value as typeof status)}>
                  <option value="all">All statuses</option>
                  {Object.keys(statusIcons).map(label => <option key={label}>{label}</option>)}
                </select>
              </label>
              <label htmlFor="library-platform">Platform
                <select id="library-platform" value={filterPlatform} onChange={e => change({ filterPlatform: e.target.value as typeof filterPlatform })}>
                  <option value="all">All platforms</option><option>Nintendo Switch</option><option>Nintendo Switch 2</option>
                </select>
              </label>
              <label htmlFor="library-format">Format
                <select id="library-format" value={filterFormat} onChange={e => change({ filterFormat: e.target.value as typeof filterFormat })}>
                  <option value="all">All formats</option><option>Physical</option><option>Digital</option>
                </select>
              </label>
              <label htmlFor="library-progress">Progress
                <select id="library-progress" value={filterCompleted} onChange={e => change({ filterCompleted: e.target.value as typeof filterCompleted })}>
                  <option value="all">All games</option><option value="completed">Completed</option><option value="not_completed">Unfinished</option>
                </select>
              </label>
              <label htmlFor="library-favorites">Favorites
                <select id="library-favorites" value={filterFavorite} onChange={e => change({ filterFavorite: e.target.value as typeof filterFavorite })}>
                  <option value="all">All games</option><option value="favorites_only">Favorites only</option><option value="not_favorites">Not favorites</option>
                </select>
              </label>
            </div>
          )}
          {showCounts && (
            <div className="collection-results">
              <span role="status">{results.length} of {games.length} games{lookup && ` · ${results.filter(g => g.status === 'Owned').length} marked Owned`}</span>
              {!lookup && filterCount > 0 && <Button variant="link" onClick={clearFilters}>Clear filters</Button>}
            </div>
          )}
        </>
      )}
      {canWrite && suggestSharing && games.length > 0 && (
        <SharePromptBanner onShareClick={() => setSharing(true)} onDismiss={() => {
          setSuggestSharing(false);
          try { localStorage.setItem('dismissedSharePrompt', 'true'); }
          catch (error) { logger.error('Could not save sharing preference', error); }
        }} />
      )}
      {source !== 'missing' && results.length === 0 && (
        <section className="collection-empty">
          <FontAwesomeIcon icon={games.length ? faMagnifyingGlass : faGamepad} />
          <h2>{games.length ? 'No matching games' : 'Your library is empty'}</h2>
          <p>{source === 'cache' ? 'These results only include games saved on this device.'
            : games.length ? 'Check the spelling or clear your search and filters.' : 'Add your first game to start your collection.'}</p>
          {games.length > 0 && <Button variant="secondary" onClick={() => {
            if (!lookup) clearFilters();
            setQuery('');
            input.current?.focus();
          }}>Show all games</Button>}
        </section>
      )}
      <div className={`shelf collection-${visibleView}`}>
        {results.map(game => (
          <GameCard key={game.id} game={game} view={visibleView} lookup={lookup} onManage={canWrite ? () => {
            setDeleteError(false);
            setAction({ mode: 'manage', game });
          } : undefined} />
        ))}
      </div>

      {canWrite && sharing && userId && (
        <ShareLibraryModal userId={userId} onClose={() => setSharing(false)} onSharingEnabled={() => setSuggestSharing(false)} />
      )}
      {canWrite && action && (action.mode === 'edit' ? (
        <EditGameModal game={action.game} onSave={edit} onClose={() => setAction(null)} />
      ) : (
        <ModalOverlay onClose={() => { if (!deleting) setAction(null); }} aria-labelledby="manage-title">
          <div className="delete-confirmation-modal">
            <header className="modal-header">
              <h2 id="manage-title">{action.mode === 'delete' ? 'Delete game?' : action.game.title}</h2>
              <button className="modal-close" aria-label="Close" disabled={deleting} onClick={() => setAction(null)}><FontAwesomeIcon icon={faXmark} /></button>
            </header>
            {action.mode === 'delete' ? (
              <>
                <div className="modal-content">
                  <p>Remove <strong>{action.game.title}</strong> from your library? This cannot be undone.</p>
                  {deleteError && <p className="warning-text" role="alert">Could not delete this game. Please try again.</p>}
                </div>
                <div className="modal-actions">
                  <Button variant="secondary" disabled={deleting} onClick={() => setAction(null)}>Cancel</Button>
                  <Button variant="danger" loading={deleting} onClick={() => remove(action.game)}>Delete game</Button>
                </div>
              </>
            ) : (
              <>
                <div className="modal-content">
                  <p>{action.game.platform} · {action.game.format} · {action.game.status}</p>
                  <GameDates game={action.game} />
                </div>
                <div className="modal-actions">
                  <Button variant="secondary" icon={<FontAwesomeIcon icon={faTrash} />} onClick={() => setAction({ ...action, mode: 'delete' })}>Delete</Button>
                  <Button icon={<FontAwesomeIcon icon={faPenToSquare} />} onClick={() => setAction({ ...action, mode: 'edit' })}>Edit game</Button>
                </div>
              </>
            )}
          </div>
        </ModalOverlay>
      ))}
    </div>
  );
}

function GameDates({ game }: { game: GameEntry }) {
  return (
    <div className="collection-dates">
      {game.purchaseDate && <span><FontAwesomeIcon icon={faCartShopping} /> Purchased {game.purchaseDate}</span>}
      {game.completedDate && <span><FontAwesomeIcon icon={faTrophy} /> Completed {game.completedDate}</span>}
    </div>
  );
}

interface GameCardProps {
  game: GameEntry;
  view: Preferences['viewMode'];
  lookup: boolean;
  onManage?: () => void;
}

function GameCard({ game, view, lookup, onManage }: GameCardProps) {
  const [broken, setBroken] = useState<string>();
  const cover = coverImageUrl(game.coverUrl);
  const second = game.platform === 'Nintendo Switch 2';
  return (
    <article className="shelf-game">
      <Link to={`/game/${game.id}`} state={{ fromLibrary: true, lookup }} className="shelf-link">
        <div className="collection-cover">
          {cover && broken !== cover ? (
            <img src={cover} alt="" loading="lazy" onError={() => setBroken(cover)} />
          ) : <FontAwesomeIcon icon={faGamepad} />}
        </div>
        <div className="collection-info">
          <h2>{game.title}</h2>
          <div className="shelf-meta">
            <span className={second ? 'console-two' : 'console-one'}>{second ? 'Switch 2' : 'Switch'}</span>
            <span><FontAwesomeIcon icon={game.format === 'Physical' ? faBox : faCloud} /> {game.format}</span>
          </div>
          <div className="shelf-markers">
            <span className="collection-status" data-status={game.status}>
              <FontAwesomeIcon icon={statusIcons[game.status]} /> {game.status}
            </span>
            {game.isFavorite && <span role="img" aria-label="Favorite" title="Favorite"><FontAwesomeIcon icon={faStar} /></span>}
            {game.completed && <span role="img" aria-label="Completed" title="Completed"><FontAwesomeIcon icon={faTrophy} /></span>}
          </div>
          {view === 'list' && (
            <>
              <GameDates game={game} />
              {game.notes && <p>{game.notes}</p>}
            </>
          )}
        </div>
      </Link>
      {onManage && (
        <button className="shelf-manage" aria-label={`Manage ${game.title}`} aria-haspopup="dialog" onClick={onManage}>
          <FontAwesomeIcon icon={faEllipsis} />
        </button>
      )}
    </article>
  );
}
