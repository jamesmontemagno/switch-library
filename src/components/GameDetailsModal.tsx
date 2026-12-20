import { useEffect, useEffectEvent, useId, useState, type ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowUpRightFromSquare, faBox, faCloud, faGamepad, faPenToSquare,
  faPlay, faShoppingCart, faStar, faTrophy, faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { logger } from '../services/logger';
import {
  getDevelopers, getGameById, getGenres, getPublishers, getRegionName,
  mapIdsToNames, PLATFORM_IDS, type TheGamesDBGame,
} from '../services/thegamesdb';
import type { GameEntry } from '../types';
import { coverImageUrl } from '../utils/coverImageUrl';
import { Button } from './Button';
import { ModalOverlay } from './ModalOverlay';
import './AddGameModal.css';
import './GameDetailsModal.css';

interface GameDetailsModalProps {
  gameId: number;
  onClose: () => void;
}

export function GameDetailsModal({ gameId, onClose }: GameDetailsModalProps) {
  const titleId = useId();
  const online = useOnlineStatus();

  return (
    <ModalOverlay onClose={onClose} aria-labelledby={titleId}>
      <div className="modal game-details-modal">
        <header className="modal-header">
          <h2 id={titleId}>Game details</h2>
          <button type="button" onClick={onClose} className="modal-close" aria-label="Close">
            <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
          </button>
        </header>
        {online ? (
          <GameDetailsView key={gameId} gameId={gameId} />
        ) : (
          <p className="game-profile-message" role="status">You’re offline. Reconnect to view catalog details.</p>
        )}
      </div>
    </ModalOverlay>
  );
}

function formatDate(value?: string) {
  if (!value) return 'Not set';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not set';
  // Calendar dates have no local time and must not shift to the previous day.
  return date.toLocaleDateString(undefined, {
    dateStyle: 'medium',
    timeZone: value.length === 10 ? 'UTC' : undefined,
  });
}

function amazonSearchUrl(title: string) {
  const params = new URLSearchParams({
    k: `${title} nintendo switch`,
    tag: 'jamesmontemagno-20',
    linkCode: 'sl2',
    linkId: 'c39dc3a5b6ed08ee2c4f1bc5c4b45225',
    ref: 'as_li_ss_tl',
  });
  return `https://www.amazon.com/s?${params}`;
}

interface GameCoverProps {
  src?: string;
  fallback?: string;
  lazy?: boolean;
}

export function GameCover({ src, fallback, lazy }: GameCoverProps) {
  const [failed, setFailed] = useState<string[]>([]);
  const url = [src, fallback].map(coverImageUrl).find(value => value && !failed.includes(value));
  return (
    <div className="game-case" aria-hidden="true">
      <FontAwesomeIcon icon={faGamepad} aria-hidden="true" />
      {url && (
        <img
          key={url}
          src={url}
          alt=""
          loading={lazy ? 'lazy' : 'eager'}
          onError={() => setFailed(previous => [...previous, url])}
        />
      )}
    </div>
  );
}

type Facts = [string, ReactNode][];

function GameFacts({ items }: { items: Facts }) {
  return (
    <dl className="game-facts">
      {items.map(([label, value]) => value != null && value !== '' && (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function CollectionInfo({ entry }: { entry: GameEntry }) {
  return (
    <section className="game-profile__collection">
      <h2>My collection</h2>
      <GameFacts items={[
        ['Purchased', formatDate(entry.purchaseDate)],
        ['Completion date', formatDate(entry.completedDate)],
        ['Added to library', formatDate(entry.createdAt)],
        ['Last updated', formatDate(entry.updatedAt)],
      ]} />
    </section>
  );
}

interface GameDetailsViewProps {
  gameId?: number;
  entry?: GameEntry;
  readOnly?: boolean;
  savingCover?: boolean;
  onEdit?: () => void;
  onCoverFound?: (url: string) => void;
}

// Library details and catalog previews share the same cover, metadata and links.
export function GameDetailsView({ gameId, entry, readOnly, savingCover, onEdit, onCoverFound }: GameDetailsViewProps) {
  const [game, setGame] = useState<TheGamesDBGame | null>();
  const [credits, setCredits] = useState<Facts>([]);
  const [attempt, setAttempt] = useState(0);
  const reportCover = useEffectEvent((url: string) => onCoverFound?.(url));

  useEffect(() => {
    if (!gameId || readOnly || !navigator.onLine) return;
    let active = true;

    async function load(id: number) {
      const data = await getGameById(id);
      if (!active || !navigator.onLine) return;
      setGame(data);
      if (!data) return;

      const art = data.boxart;
      const thumbnail = art?.thumb || art?.small || art?.medium || art?.original;
      if (thumbnail) reportCover(thumbnail);

      const [genres, developers, publishers] = await Promise.all([
        data.genres?.length ? getGenres() : {},
        data.developers?.length ? getDevelopers() : {},
        data.publishers?.length ? getPublishers() : {},
      ]);
      if (active) {
        setCredits([
          ['Genres', mapIdsToNames(data.genres, genres).join(', ')],
          ['Developers', mapIdsToNames(data.developers, developers).join(', ')],
          ['Publishers', mapIdsToNames(data.publishers, publishers).join(', ')],
        ]);
      }
    }

    load(gameId).catch(error => {
      logger.error('Could not load game information', error);
      if (active) setGame(current => current ?? null);
    });
    return () => { active = false; };
  }, [gameId, readOnly, attempt]);

  const catalogStatus = !readOnly && gameId != null && !game && (
    <div className="game-profile-message" role="status">
      {game === undefined ? 'Loading game information…' : (
        <>
          Game information is unavailable.
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setGame(undefined);
              setAttempt(value => value + 1);
            }}
          >
            Try again
          </Button>
        </>
      )}
    </div>
  );
  if (!entry && !game) return catalogStatus;

  const title = entry?.title || game?.game_title || 'Untitled game';
  const platform = entry?.platform || (game?.platform === PLATFORM_IDS.NINTENDO_SWITCH_2 ? 'Nintendo Switch 2' : 'Nintendo Switch');
  const Title = entry ? 'h1' : 'h3';
  const Heading = entry ? 'h2' : 'h3';
  const art = game?.boxart;
  const artUrl = art?.medium || art?.large || art?.small || art?.thumb || art?.original;
  const requirements: Facts = [
    ['OS', game?.os], ['Processor', game?.processor], ['RAM', game?.ram],
    ['Storage', game?.hdd], ['Video', game?.video], ['Sound', game?.sound],
  ];

  return (
    <div className="game-profile">
      <div className={`game-profile__hero${readOnly ? ' game-profile__hero--readonly' : ''}`}>
        <div className="game-profile__stage">
          {readOnly ? <FontAwesomeIcon icon={faGamepad} aria-hidden="true" /> : (
            <GameCover src={artUrl || entry?.coverUrl} fallback={entry?.coverUrl || art?.thumb} />
          )}
        </div>
        <div className="game-profile__summary">
          <p className="eyebrow">{platform}</p>
          <Title className="game-profile__title">{title}</Title>
          <div className="game-profile__tags">
            {entry ? (
              <>
                <span>{entry.status}</span>
                <span>
                  <FontAwesomeIcon icon={entry.format === 'Physical' ? faBox : faCloud} aria-hidden="true" />
                  {entry.format}
                </span>
                {entry.condition && <span>{entry.condition}</span>}
                {entry.completed && <span><FontAwesomeIcon icon={faTrophy} aria-hidden="true" /> Completed</span>}
                {entry.isFavorite && <span><FontAwesomeIcon icon={faStar} aria-hidden="true" /> Favorite</span>}
              </>
            ) : (
              <>
                {game?.region_id != null && <span>{getRegionName(game.region_id)}</span>}
                {game?.release_date && <span>{formatDate(game.release_date)}</span>}
              </>
            )}
          </div>
          <div className="game-profile__actions">
            {onEdit && (
              <Button icon={<FontAwesomeIcon icon={faPenToSquare} />} disabled={readOnly || savingCover} onClick={onEdit}>
                Edit game
              </Button>
            )}
            {!readOnly && (
              <a href={amazonSearchUrl(title)} target="_blank" rel="noopener noreferrer sponsored">
                <FontAwesomeIcon icon={faShoppingCart} aria-hidden="true" />
                Buy on Amazon<span className="sr-only"> (opens in a new tab)</span>
              </a>
            )}
            {game?.youtube && (
              <a href={`https://www.youtube.com/watch?v=${encodeURIComponent(game.youtube)}`} target="_blank" rel="noopener noreferrer">
                <FontAwesomeIcon icon={faPlay} aria-hidden="true" />
                Watch trailer<span className="sr-only"> on YouTube (opens in a new tab)</span>
              </a>
            )}
          </div>
          {entry && <CollectionInfo entry={entry} />}
        </div>
      </div>
      {entry?.notes && (
        <section className="game-profile__panel">
          <h2>My notes</h2>
          <p>{entry.notes}</p>
        </section>
      )}
      {catalogStatus}
      {game && (
        <div className="game-profile__catalog">
          {game.overview && (
            <section className="game-profile__panel">
              <Heading>Overview</Heading>
              <p>{game.overview}</p>
            </section>
          )}
          <section className="game-profile__panel">
            <Heading>Game information</Heading>
            <GameFacts items={[
              ['Release date', game.release_date ? formatDate(game.release_date) : 'TBA'],
              ['Region', game.region_id != null ? getRegionName(game.region_id) : undefined],
              ['Players', game.players],
              ['Rating', game.rating],
              ['Co-op', game.coop],
              ...credits,
              ['Alternate names', game.alternates?.join(', ')],
              ['Last updated', game.last_updated && formatDate(game.last_updated)],
              ['TheGamesDB ID', (
                <a href={`https://thegamesdb.net/game.php?id=${game.id}`} target="_blank" rel="noopener noreferrer">
                  {game.id} <FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden="true" />
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              )],
            ]} />
          </section>
          {requirements.some(([, value]) => value) && (
            <section className="game-profile__panel">
              <Heading>System requirements</Heading>
              <GameFacts items={requirements} />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
