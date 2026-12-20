import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowLeft, faArrowRight, faBox, faCalendarDays, faCheck, faCloud, faFire, faGamepad,
  faGripLines, faHeart, faList, faMagnifyingGlass, faPlus, faSliders, faStar, faTableCells,
  faTrashCan, faTrophy, faUsers, faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { useAuth } from '../hooks/useAuth';
import { usePreferences, type UserPreferences } from '../hooks/usePreferences';
import { useSEO } from '../hooks/useSEO';
import { useToast } from '../contexts/ToastContext';
import type { Format, GameEntry, GameStatus, Platform, TrendingGame, TrendingResponse } from '../types';
import {
  getRecentGames, getRegionName, getUpcomingGames, isTheGamesDBConfigured, PLATFORM_IDS,
  REGIONS, searchGames, type BulkGameResult,
} from '../services/thegamesdb';
import { deleteGame, getTrendingGames, loadGamesWithStatus, saveGame } from '../services/database';
import { isSupabaseConfigured } from '../services/supabase';
import { logger } from '../services/logger';
import { coverImageUrl } from '../utils/coverImageUrl';
import { ModalOverlay } from '../components/ModalOverlay';
import { ManualAddGameModal } from '../components/ManualAddGameModal';
import { FirstGameCelebrationModal } from '../components/FirstGameCelebrationModal';
import { ShareLibraryModal } from '../components/ShareLibraryModal';
import { GameDetailsModal } from '../components/GameDetailsModal';
import { SegmentedControl } from '../components/SegmentedControl';
import './Search.css';

const FIRST_GAME_CELEBRATION_KEY = 'hasSeenFirstGameCelebration';
const releaseDate = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
});
const releaseDay = new Intl.DateTimeFormat('en-US', {
  weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC',
});

type SearchPreferences = NonNullable<UserPreferences['search']>;
type NewGame = Omit<GameEntry, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;
type PlatformFilter = Platform | 'all';
interface CatalogGame extends BulkGameResult {
  players?: number;
  rating?: string;
  addCount?: number;
}

function gameDate(date?: string, upcoming = false) {
  // Release dates are calendar days, not instants in the viewer's time zone.
  const time = Date.parse(date?.slice(0, 10) ?? '');
  return Number.isNaN(time) ? 'TBA' : (upcoming ? releaseDay : releaseDate).format(time);
}

function platformName(id: number): Platform {
  return id === PLATFORM_IDS.NINTENDO_SWITCH_2 ? 'Nintendo Switch 2' : 'Nintendo Switch';
}

function Cover({ url: source }: { url?: string }) {
  const url = coverImageUrl(source);
  const [failedUrl, setFailedUrl] = useState<string>();
  return (
    <div className="catalog-cover" aria-hidden="true">
      {url && failedUrl !== url ? (
        <img loading="lazy" decoding="async" src={url} alt="" onError={() => setFailedUrl(url)} />
      ) : (
        <FontAwesomeIcon icon={faGamepad} aria-hidden="true" />
      )}
    </div>
  );
}

type Dialog =
  | { type: 'details'; id: number }
  | { type: 'add'; game: CatalogGame }
  | { type: 'remove'; entry: GameEntry }
  | { type: 'manual' }
  | { type: 'celebrate'; title: string }
  | { type: 'share' };

interface CatalogContextValue {
  entries: Map<number, GameEntry>;
  canEdit: boolean;
  upcoming: boolean;
  open: (dialog: Dialog) => void;
}

const CatalogContext = createContext<CatalogContextValue | null>(null);

function ManualAddButton() {
  const { canEdit, open } = useContext(CatalogContext)!;
  return (
    <button className="catalog-button" disabled={!canEdit} aria-haspopup="dialog" onClick={() => open({ type: 'manual' })}>
      <FontAwesomeIcon icon={faPlus} aria-hidden="true" /> Add manually
    </button>
  );
}

interface EntryActionProps {
  action: Extract<Dialog, { type: 'add' | 'remove' }>;
  upcoming: boolean;
  initialFormat: Format;
  onClose: () => void;
  onAdd: (entry: NewGame) => Promise<void>;
  onRemove: (entry: GameEntry) => Promise<void>;
}

function EntryAction({ action, upcoming, initialFormat, onAdd, onRemove, onClose }: EntryActionProps) {
  const game = action.type === 'add' ? action.game : null;
  const [status, setStatus] = useState<GameStatus>(upcoming ? 'Wishlist' : 'Owned');
  const [platform, setPlatform] = useState<Platform>(() => game ? platformName(game.platformId) : 'Nintendo Switch');
  const [format, setFormat] = useState(initialFormat);
  const [completed, setCompleted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const close = () => { if (!busy) onClose(); };

  async function submit() {
    if (busy) return;
    setFailed(false);
    setBusy(true);
    try {
      if (action.type === 'remove') {
        await onRemove(action.entry);
      } else {
        await onAdd({
          title: action.game.title, platform, status, format,
          completed: completed || undefined,
          thegamesdbId: action.game.id,
          coverUrl: action.game.coverUrl,
        });
      }
    } catch (error) {
      logger.error('Could not update library', error);
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <ModalOverlay onClose={close} aria-labelledby="catalog-action-title">
      <form
        className={`game-entry-dialog ${game ? 'modal quick-add-modal' : 'delete-confirmation-modal'}`}
        aria-busy={busy}
        onSubmit={event => { event.preventDefault(); void submit(); }}
      >
        <header className="modal-header">
          <h2 id="catalog-action-title">{game ? 'Add to collection' : 'Remove from library?'}</h2>
          <button type="button" onClick={close} className="modal-close" aria-label="Close" disabled={busy}>
            <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
          </button>
        </header>
        <div className="modal-content">
          {action.type === 'remove' ? (
            <>
              <p>Remove <strong>{action.entry.title}</strong> ({action.entry.status}, {action.entry.format}) from your library?</p>
              <p className="warning-text">This cannot be undone.</p>
            </>
          ) : (
            <>
              <div className="catalog-preview">
                <Cover url={action.game.coverUrl} />
                <div>
                  <h3>{action.game.title}</h3>
                  <span>{gameDate(action.game.releaseDate)}</span>
                  {action.game.region_id != null && <> · {getRegionName(action.game.region_id)}</>}
                </div>
              </div>
              <div className="form-group">
                <label htmlFor="quick-add-status">Status</label>
                <select id="quick-add-status" value={status} disabled={busy} onChange={e => setStatus(e.target.value as GameStatus)}>
                  <option>Owned</option>
                  <option>Wishlist</option>
                  <option>Borrowed</option>
                  <option>Lent</option>
                  <option>Sold</option>
                </select>
              </div>
              <fieldset className="form-group entry-choice" disabled={busy}>
                <legend>Platform</legend>
                <div>
                  {(['Nintendo Switch', 'Nintendo Switch 2'] as const).map((value, index) => (
                    <label key={value} htmlFor={`catalog-platform-${index}`}>
                      <input id={`catalog-platform-${index}`} type="radio" name="platform" checked={value === platform} onChange={() => setPlatform(value)} />
                      {value === 'Nintendo Switch' ? 'Switch' : 'Switch 2'}
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset className="form-group entry-choice" disabled={busy}>
                <legend>{status === 'Wishlist' ? 'Planned format' : 'Format'}</legend>
                <div>
                  {(['Physical', 'Digital'] as const).map(value => (
                    <label key={value} htmlFor={`catalog-${value}`}>
                      <input id={`catalog-${value}`} type="radio" name="format" checked={value === format} onChange={() => setFormat(value)} />
                      <FontAwesomeIcon icon={value === 'Digital' ? faCloud : faBox} aria-hidden="true" /> {value}
                    </label>
                  ))}
                </div>
              </fieldset>
              {!upcoming && (
                <div className="entry-checks">
                  <label htmlFor="catalog-completed">
                    <input id="catalog-completed" type="checkbox" disabled={busy} checked={completed} onChange={e => setCompleted(e.target.checked)} />
                    <FontAwesomeIcon icon={faTrophy} aria-hidden="true" /> Completed
                  </label>
                </div>
              )}
            </>
          )}
          {failed && <p role="alert" className="entry-error">Could not {game ? 'add' : 'remove'} this game. Please try again.</p>}
        </div>
        <div className="modal-actions">
          <button type="button" className="btn-cancel" onClick={close} disabled={busy}>Cancel</button>
          <button type="submit" className={game ? 'btn-submit' : 'btn-delete'} disabled={busy}>
            {busy ? 'Saving…' : !game ? 'Remove from library' : status === 'Wishlist' ? 'Add to wishlist' : 'Add to collection'}
          </button>
        </div>
      </form>
    </ModalOverlay>
  );
}

// Search and the calendar use the same library snapshot and collection actions.
export function GameCatalog({ children, upcoming = false }: { children: ReactNode; upcoming?: boolean }) {
  const { user } = useAuth();
  const userId = user?.id;
  const toast = useToast();
  const [games, setGames] = useState<GameEntry[]>([]);
  const [libraryState, setLibraryState] = useState<'loading' | 'fresh' | 'cache' | 'missing'>('loading');
  const [refresh, setRefresh] = useState(0);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const focusAfterSave = useRef<HTMLButtonElement | null>(null);
  const [format, setFormat] = useState<Format>('Physical');
  const [celebrated, setCelebrated] = useState(() => {
    try {
      return localStorage.getItem(FIRST_GAME_CELEBRATION_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const canEdit = !!userId && libraryState === 'fresh';
  const entries = useMemo(() => {
    const map = new Map<number, GameEntry>();
    for (const game of games) {
      if (game.thegamesdbId && !map.has(game.thegamesdbId)) map.set(game.thegamesdbId, game);
    }
    return map;
  }, [games]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    loadGamesWithStatus(userId).then(result => {
      if (!active) return;
      setGames(result.games);
      setLibraryState(result.source);
    }).catch(() => { if (active) setLibraryState('missing'); });
    return () => { active = false; };
  }, [userId, refresh]);

  function open(next: Dialog) {
    if (next.type === 'add' || next.type === 'remove') {
      // Successful mutations replace the invoking button. Keep keyboard focus on its game.
      focusAfterSave.current = document.activeElement?.closest('.catalog-card')?.querySelector('.catalog-detail') ?? null;
    }
    setDialog(next);
  }

  useEffect(() => {
    if (dialog) return;
    if (document.activeElement === document.body) focusAfterSave.current?.focus({ preventScroll: true });
    focusAfterSave.current = null;
  }, [dialog]);

  const close = () => setDialog(null);
  async function add(entry: NewGame) {
    if (!userId || !canEdit || !navigator.onLine) throw new Error('Library unavailable');
    const now = new Date().toISOString();
    const saved = await saveGame({
      ...entry, id: crypto.randomUUID(), userId, createdAt: now, updatedAt: now,
    }, games, !!entry.thegamesdbId);
    if (!saved) throw new Error('Save failed');
    setGames(previous => [...previous, saved]);
    if (entry.thegamesdbId) setFormat(entry.format);
    if (!games.length && !celebrated) {
      setDialog({ type: 'celebrate', title: saved.title });
    } else {
      close();
      toast.success(entry.status === 'Wishlist' ? 'Added to wishlist' : 'Added to library');
    }
  }

  async function remove(entry: GameEntry) {
    if (!canEdit || !navigator.onLine || !await deleteGame(entry.id, entry.userId)) throw new Error('Remove failed');
    setGames(previous => previous.filter(game => game.id !== entry.id));
    close();
    toast.success('Removed from library');
  }

  function finishCelebration(share: boolean) {
    setCelebrated(true);
    try {
      localStorage.setItem(FIRST_GAME_CELEBRATION_KEY, 'true');
    } catch (error) {
      logger.error('Could not store celebration preference', error);
    }
    setDialog(share ? { type: 'share' } : null);
  }

  return (
    <CatalogContext value={{ entries, canEdit, upcoming, open }}>
      <div className="game-catalog">
        <header className="catalog-header">
          <div>
            <p className="eyebrow">{upcoming ? 'Release calendar' : 'Switch & Switch 2'}</p>
            <h1>{upcoming ? 'Upcoming releases' : 'Find games'}</h1>
          </div>
          {upcoming ? (
            <Link className="catalog-button" to="/search?mode=recent">
              Recent releases <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
            </Link>
          ) : <ManualAddButton />}
        </header>
        {libraryState === 'loading' && <span role="status" className="sr-only">Checking your library…</span>}
        {(libraryState === 'cache' || libraryState === 'missing') && (
          <div className="catalog-warning" role="alert">
            {libraryState === 'cache' ? 'Showing your saved library. Changes are paused.' : 'Unable to check your library. Changes are paused.'}
            <button className="catalog-button" onClick={() => { setLibraryState('loading'); setRefresh(count => count + 1); }}>Retry</button>
          </div>
        )}
        {children}
        {(dialog?.type === 'add' || dialog?.type === 'remove') && (
          <EntryAction action={dialog} upcoming={upcoming} initialFormat={format} onAdd={add} onRemove={remove} onClose={close} />
        )}
        {dialog?.type === 'manual' && <ManualAddGameModal onClose={close} onAdd={add} />}
        {dialog?.type === 'celebrate' && (
          <FirstGameCelebrationModal
            gameTitle={dialog.title}
            onEnableSharing={() => finishCelebration(true)}
            onDismiss={() => finishCelebration(false)}
          />
        )}
        {dialog?.type === 'share' && userId && <ShareLibraryModal userId={userId} onClose={close} />}
        {dialog?.type === 'details' && <GameDetailsModal gameId={dialog.id} onClose={close} />}
      </div>
    </CatalogContext>
  );
}

interface GameShelfProps {
  games: CatalogGame[];
  view?: SearchPreferences['viewMode'];
}

export function GameShelf({ games, view = 'grid' }: GameShelfProps) {
  const { entries, canEdit, upcoming, open } = useContext(CatalogContext)!;
  const compact = view === 'compact';
  const addLabel = upcoming ? 'Add to wishlist' : 'Add to collection';
  return (
    <div className={`catalog-shelf catalog-shelf--${view}`}>
      {games.map(game => {
        const entry = entries.get(game.id);
        const title = game.title || `Game #${game.id}`;
        const consoleName = entry?.platform ?? (game.platformId ? platformName(game.platformId) : undefined);
        const switch2 = consoleName === 'Nintendo Switch 2';
        const label = [title, consoleName, game.region_id != null && getRegionName(game.region_id)].filter(Boolean).join(', ');
        return (
          <article key={`${game.id}-${game.region_id}`} className="catalog-card">
            <div className="catalog-art">
              <Cover url={game.coverUrl} />
              {entry && !compact && (
                <span className="catalog-status" data-status={entry.status}>
                  <FontAwesomeIcon icon={entry.status === 'Wishlist' ? faHeart : faCheck} aria-hidden="true" />
                  {entry.status}
                </span>
              )}
            </div>
            <div className="catalog-description">
              {upcoming && <div className="catalog-date">{gameDate(game.releaseDate, true)}</div>}
              <h3>
                <button className="catalog-detail" onClick={() => open({ type: 'details', id: game.id })}
                  title={title} aria-label={`View details for ${label}`} aria-haspopup="dialog">
                  <span>{title}</span>
                </button>
              </h3>
              <div className="catalog-meta">
                {consoleName && <span className="catalog-platform" data-switch2={switch2}>{switch2 ? 'Switch 2' : 'Switch'}</span>}
                {game.region_id != null && <span>{getRegionName(game.region_id)}</span>}
                {compact && entry && <span className="catalog-status" data-status={entry.status}>{entry.status} · {entry.format}</span>}
              </div>
              {!upcoming && !compact && (
                <div className="catalog-meta">
                  <span>{gameDate(game.releaseDate)}</span>
                  {!!game.players && <span><FontAwesomeIcon icon={faUsers} aria-hidden="true" /> {game.players}<span className="sr-only"> players</span></span>}
                  {game.rating && <span><FontAwesomeIcon icon={faStar} aria-hidden="true" /> {game.rating}</span>}
                </div>
              )}
              {game.addCount != null && game.addCount > 1 && (
                <span className="catalog-count">{game.addCount} additions</span>
              )}
              {view === 'list' && game.overview && <p className="catalog-overview">{game.overview}</p>}
            </div>
            {entry ? (
              <div className="catalog-owned">
                {!compact && (
                  <Link className="catalog-entry" to={upcoming ? '/library' : `/game/${entry.id}`}
                    aria-label={`View ${title} in library, ${entry.status}, ${entry.format}`} title="View in library">
                    <FontAwesomeIcon icon={entry.format === 'Digital' ? faCloud : faBox} aria-hidden="true" />
                    {entry.format}
                    {upcoming && <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />}
                  </Link>
                )}
                {!upcoming && (
                  <button className="catalog-remove" disabled={!canEdit} aria-label={`Remove ${label} from library`}
                    title="Remove from library" aria-haspopup="dialog" onClick={() => open({ type: 'remove', entry })}>
                    <FontAwesomeIcon icon={faTrashCan} aria-hidden="true" />
                  </button>
                )}
              </div>
            ) : (
              <button className="catalog-button catalog-add" disabled={!canEdit} aria-label={`${addLabel}: ${label}`}
                title={addLabel} aria-haspopup="dialog" onClick={() => open({ type: 'add', game: { ...game, title } })}>
                <FontAwesomeIcon icon={upcoming ? faHeart : faPlus} aria-hidden="true" />
                {!compact && <span>{addLabel}</span>}
              </button>
            )}
          </article>
        );
      })}
    </div>
  );
}

export function CatalogPlatform({ value, onChange }: { value: PlatformFilter; onChange: (platform: PlatformFilter) => void }) {
  return (
    <label className="catalog-field" htmlFor="catalog-platform">
      Platform
      <select id="catalog-platform" value={value} onChange={e => onChange(e.target.value as PlatformFilter)}>
        <option value="all">All Switch</option>
        <option value="Nintendo Switch">Switch</option>
        <option value="Nintendo Switch 2">Switch 2</option>
      </select>
    </label>
  );
}

function CatalogLoading({ text }: { text: string }) {
  return (
    <div className="catalog-loading" role="status">
      <span>{text}</span>
      <div className="catalog-shelf catalog-shelf--grid" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => <div key={index} className="catalog-cover" />)}
      </div>
    </div>
  );
}

function CatalogNotice({ title, children, error = false }: { title: string; children: ReactNode; error?: boolean }) {
  return (
    <div className="catalog-notice" role={error ? 'alert' : 'status'}>
      <FontAwesomeIcon icon={faGamepad} aria-hidden="true" />
      <h2>{title}</h2>
      {children}
    </div>
  );
}

interface PageRequest {
  platform: PlatformFilter;
  query?: string;
  daysAhead?: number;
}

interface GamePage {
  games: CatalogGame[];
  totalCount: number;
  totalPages: number;
}

async function fetchPage({ platform, query, daysAhead }: PageRequest, page: number): Promise<GamePage> {
  const platformId = platform === 'all' ? undefined : platform === 'Nintendo Switch 2'
    ? PLATFORM_IDS.NINTENDO_SWITCH_2 : PLATFORM_IDS.NINTENDO_SWITCH;
  if (daysAhead) return getUpcomingGames(daysAhead, platformId, page, 50);
  if (!query) return getRecentGames(platformId, page, 20);

  const result = await searchGames(query, { platformId, page, pageSize: 20 });
  // A successful SQL search supplies counts even when there are no matches.
  if (!result.count && result.totalCount == null) throw new Error('Search unavailable');
  return {
    games: result.games.map(game => ({
      id: game.id,
      title: game.game_title,
      platform: platformName(game.platform),
      platformId: game.platform,
      region_id: game.region_id,
      releaseDate: game.release_date,
      coverUrl: game.boxart?.medium || game.boxart?.small || game.boxart?.thumb || game.boxart?.original,
      players: game.players,
      rating: game.rating,
      overview: game.overview,
    })),
    totalCount: result.totalCount ?? result.count,
    totalPages: result.totalPages ?? Math.ceil((result.totalCount ?? result.count) / 20),
  };
}

interface CatalogResultsProps extends PageRequest {
  children: (games: CatalogGame[]) => ReactNode;
}

export function CatalogResults({ platform, daysAhead, query, children }: CatalogResultsProps) {
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<GamePage | 'error' | null>(null);
  const region = useRef<HTMLElement>(null);

  useEffect(() => {
    let active = true;
    fetchPage({ platform, daysAhead, query }, page).then(data => {
      if (active) setResult(data);
    }).catch(error => {
      logger.error('Could not load catalog', error);
      if (active) setResult('error');
    });
    return () => { active = false; };
  }, [platform, daysAhead, query, page, attempt]);

  function goToPage(next: number) {
    setPage(next);
    setResult(null);
    if (page === next) setAttempt(value => value + 1);
    region.current?.focus({ preventScroll: true });
    region.current?.scrollIntoView({ block: 'start' });
  }

  const kind = query ? 'search results' : daysAhead ? 'upcoming releases' : 'recent releases';
  const pagination = result && result !== 'error' && result.totalPages > 1 && (
    <div className="catalog-pages">
      <button className="catalog-button" aria-label="Previous page" disabled={page === 1} onClick={() => goToPage(page - 1)}>
        <FontAwesomeIcon icon={faArrowLeft} aria-hidden="true" />
      </button>
      <span>Page {page} of {result.totalPages}</span>
      <button className="catalog-button" aria-label="Next page" disabled={page >= result.totalPages} onClick={() => goToPage(page + 1)}>
        <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
      </button>
    </div>
  );

  return (
    <section ref={region} tabIndex={-1} className="catalog-results" aria-label={kind}>
      {!result ? (
        <CatalogLoading text={query ? 'Searching games…' : `Loading ${kind}…`} />
      ) : result === 'error' ? (
        <CatalogNotice title={`Could not load ${kind}`} error>
          <p>Check your connection and try again.</p>
          <button className="catalog-button" onClick={() => goToPage(page)}>Retry</button>
        </CatalogNotice>
      ) : !result.games.length ? (
        <CatalogNotice title={query ? `No matches for “${query}”` : `No ${kind} to show`}>
          <p>{query ? 'Try a shorter title, change the platform or add the game manually.' : 'Try different filters or check back later.'}</p>
          {query ? <ManualAddButton /> : <button className="catalog-button" onClick={() => goToPage(1)}>Try again</button>}
        </CatalogNotice>
      ) : (
        <>
          <div className="catalog-summary">
            {daysAhead ? (
              <p className="catalog-summary-small" role="status">
                <strong>{result.totalCount.toLocaleString()} {result.totalCount === 1 ? 'game' : 'games'}</strong> in the next {daysAhead} days
              </p>
            ) : (
              <h2 aria-live="polite">
                {query ? `Results for “${query}”` : 'Recent releases'}
                <span>{result.totalCount.toLocaleString()} {result.totalCount === 1 ? 'game' : 'games'}</span>
              </h2>
            )}
            {pagination}
          </div>
          {children(result.games)}
          {pagination}
        </>
      )}
    </section>
  );
}

function Trending({ view }: { view: SearchPreferences['viewMode'] }) {
  const { user } = useAuth();
  const [data, setData] = useState<TrendingResponse | 'error' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const community = isSupabaseConfigured();

  useEffect(() => {
    let active = true;
    getTrendingGames(user?.id).then(result => {
      if (active) setData(result);
    }).catch(() => { if (active) setData('error'); });
    return () => { active = false; };
  }, [user?.id, attempt]);

  if (!data) return <CatalogLoading text="Loading trending games…" />;
  if (data === 'error' || (!data.recentlyAdded.length && !data.topGames.length)) {
    return (
      <CatalogNotice title={data === 'error' ? 'Could not load trending games' : 'No trending games yet'} error={data === 'error'}>
        <p>{community ? 'Check back later for community picks.' : 'In demo mode, games you add from search appear here.'}</p>
        <button className="catalog-button" onClick={() => { setData(null); setAttempt(value => value + 1); }}>Retry</button>
      </CatalogNotice>
    );
  }

  function toGame(game: TrendingGame): CatalogGame {
    const id = game.platformId ?? (game.platform === 'Nintendo Switch 2' ? PLATFORM_IDS.NINTENDO_SWITCH_2
      : game.platform === 'Nintendo Switch' ? PLATFORM_IDS.NINTENDO_SWITCH : 0);
    return {
      ...game, id: game.thegamesdbId, title: game.title || `Game #${game.thegamesdbId}`,
      platform: platformName(id), platformId: id,
    };
  }

  return (
    <>
      <section className="catalog-results">
        <div className="catalog-summary">
          <h2>{community ? 'Recently added' : 'Your recent additions'}<span>{community ? 'Community · Last 30 days' : 'Demo library'}</span></h2>
        </div>
        {data.recentlyAdded.length ? <GameShelf view={view} games={data.recentlyAdded.map(toGame)} /> : <p>No recent additions yet.</p>}
      </section>
      {community && (
        <section className="catalog-results">
          <div className="catalog-summary"><h2>Top games<span>Most added by the community</span></h2></div>
          <GameShelf view={view} games={data.topGames.map(toGame)} />
        </section>
      )}
    </>
  );
}

function searchResults(games: CatalogGame[], { region, sortBy }: SearchPreferences) {
  const filtered = games.filter(game => region === 'all' || game.region_id === region || (region === 1 && game.region_id === 2));
  const northAmerica = (game: CatalogGame) => Number(game.region_id === 1 || game.region_id === 2);
  return filtered.sort((a, b) => {
    switch (sortBy) {
      case 'title_asc': return a.title.localeCompare(b.title);
      case 'title_desc': return b.title.localeCompare(a.title);
      case 'release_asc': return (a.releaseDate ?? '').localeCompare(b.releaseDate ?? '');
      case 'release_desc': return (b.releaseDate ?? '').localeCompare(a.releaseDate ?? '');
      default: return northAmerica(b) - northAmerica(a);
    }
  });
}

function SearchBar({ query, onSearch }: { query: string; onSearch: (query: string) => void }) {
  const [draft, setDraft] = useState<{ query: string; text: string } | null>(null);
  const value = draft?.query === query ? draft.text : query;
  const input = useRef<HTMLInputElement>(null);
  return (
    <form className="catalog-search" role="search" onSubmit={event => {
      event.preventDefault();
      if (!value.trim() && !query) {
        input.current?.focus();
        return;
      }
      setDraft(null);
      onSearch(value.trim());
    }}>
      <label htmlFor="catalog-query">
        <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden="true" />
        <span className="sr-only">Search by game title</span>
      </label>
      <input ref={input} id="catalog-query" type="search" enterKeyHint="search" value={value}
        placeholder="Search by game title" autoComplete="off" onChange={e => setDraft({ query, text: e.target.value })} />
      {(value || query) && (
        <button className="catalog-clear" type="button" aria-label="Clear search" onClick={() => {
          setDraft(null);
          if (query) onSearch('');
          input.current?.focus();
        }}>
          <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
        </button>
      )}
      <button className="catalog-button catalog-submit" type="submit">Search</button>
    </form>
  );
}

export function Search() {
  const { preferences, updatePreferences } = usePreferences();
  const { platform = 'all', region = 'all', viewMode = 'grid', sortBy = 'relevance' } = preferences.search ?? {};
  const [params, setParams] = useSearchParams();
  const query = params.get('query')?.trim() ?? '';
  const requestedMode = params.get('mode');
  const mode = requestedMode === 'trending' || requestedMode === 'recent' ? requestedMode : query ? 'search' : 'recent';
  const [showFilters, setShowFilters] = useState(false);
  const [searchId, setSearchId] = useState(0);
  const filters = { platform, region, viewMode, sortBy };
  const update = (changes: Partial<SearchPreferences>) => updatePreferences({ search: { ...filters, ...changes } });
  const filterCount = Number(platform !== 'all') + Number(region !== 'all') + Number(sortBy !== 'relevance');

  useSEO({
    title: 'Find Nintendo Switch Games - My Switch Library',
    description: 'Search and add Nintendo Switch and Switch 2 games to your collection. Browse new releases and trending games.',
    url: 'https://myswitchlibrary.com/search',
  });

  if (!isTheGamesDBConfigured()) return <h1>Game search is unavailable</h1>;

  return (
    <GameCatalog>
      <SearchBar query={query} onSearch={value => {
        if (value !== query || mode !== 'search') setParams(value ? { query: value } : {});
        else setSearchId(id => id + 1);
      }} />
      <div className="catalog-toolbar">
        <div className="catalog-modes">
          <SegmentedControl
            options={[
              ...(query ? [{ value: 'search', label: 'Results', icon: <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden="true" /> }] : []),
              { value: 'recent', label: 'Recent', icon: <FontAwesomeIcon icon={faCalendarDays} aria-hidden="true" /> },
              { value: 'trending', label: 'Trending', icon: <FontAwesomeIcon icon={faFire} aria-hidden="true" /> },
            ]}
            ariaLabel="Browse games"
            value={mode}
            onChange={value => setParams({ ...(query && { query }), ...(value !== 'search' && { mode: value }) })}
          />
        </div>
        {mode === 'recent' && <CatalogPlatform value={platform} onChange={platform => update({ platform })} />}
        {mode === 'search' && (
          <>
            <button className="catalog-button catalog-filter-toggle" aria-expanded={showFilters} aria-controls="catalog-filters"
              onClick={() => setShowFilters(value => !value)}>
              <FontAwesomeIcon icon={faSliders} aria-hidden="true" /> Filters{filterCount > 0 && ` (${filterCount})`}
            </button>
            <div id="catalog-filters" className={`catalog-filters${showFilters ? ' is-open' : ''}`}>
              <CatalogPlatform value={platform} onChange={platform => update({ platform })} />
              <label className="catalog-field" htmlFor="catalog-region">
                Region
                <select id="catalog-region" value={region} onChange={e => update({ region: e.target.value === 'all' ? 'all' : Number(e.target.value) })}>
                  <option value="all">All regions</option>
                  {Object.entries(REGIONS).filter(([id]) => id !== '2').map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </label>
              <label className="catalog-field" htmlFor="catalog-sort">
                Sort by
                <select id="catalog-sort" value={sortBy} onChange={e => update({ sortBy: e.target.value as SearchPreferences['sortBy'] })}>
                  <option value="relevance">Relevance</option>
                  <option value="release_desc">Newest first</option>
                  <option value="release_asc">Oldest first</option>
                  <option value="title_asc">Title A–Z</option>
                  <option value="title_desc">Title Z–A</option>
                </select>
              </label>
            </div>
          </>
        )}
        <SegmentedControl
          options={[
            { value: 'grid', label: 'Grid view', icon: <FontAwesomeIcon icon={faTableCells} aria-hidden="true" /> },
            { value: 'list', label: 'List view', icon: <FontAwesomeIcon icon={faList} aria-hidden="true" /> },
            { value: 'compact', label: 'Compact view', icon: <FontAwesomeIcon icon={faGripLines} aria-hidden="true" /> },
          ]}
          value={viewMode} onChange={viewMode => update({ viewMode })} ariaLabel="View mode" variant="buttons" size="sm" iconOnly
        />
      </div>
      {mode === 'trending' ? <Trending view={viewMode} /> : (
        <CatalogResults key={`${mode}-${platform}-${query}-${searchId}`} platform={platform} query={mode === 'search' ? query : undefined}>
          {games => {
            const results = mode === 'search' ? searchResults(games, filters) : games;
            return results.length ? (
              <>
                {mode === 'search' && (region !== 'all' || sortBy !== 'relevance') && (
                  <p className="catalog-filtered" role="status">Showing {results.length} of {games.length} games on this page.</p>
                )}
                <GameShelf games={results} view={viewMode} />
              </>
            ) : (
              <CatalogNotice title="No matches on this page">
                <p>Try another page or show all regions.</p>
                <button className="catalog-button" onClick={() => update({ region: 'all' })}>Show all regions</button>
              </CatalogNotice>
            );
          }}
        </CatalogResults>
      )}
    </GameCatalog>
  );
}
