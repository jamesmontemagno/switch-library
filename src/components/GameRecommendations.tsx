import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronLeft, faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { logger } from '../services/logger';
import { getGameRecommendations, PLATFORM_IDS, type BulkGameResult } from '../services/thegamesdb';
import { GameCover } from './GameDetailsModal';
import './GameRecommendations.css';

interface GameRecommendationsProps {
  gameId: number;
  gameTitle: string;
}

export function GameRecommendations(props: GameRecommendationsProps) {
  const online = useOnlineStatus();
  return online ? <RecommendationShelf key={props.gameId} {...props} /> : null;
}

function RecommendationShelf({ gameId, gameTitle }: GameRecommendationsProps) {
  const headingId = useId();
  const shelf = useRef<HTMLUListElement>(null);
  const [games, setGames] = useState<BulkGameResult[]>();
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(true);

  useEffect(() => {
    if (!navigator.onLine) return;
    let active = true;
    getGameRecommendations(gameId, 10).then(results => {
      if (active) setGames(results);
    }).catch(error => {
      logger.error('Could not load game recommendations', error);
      if (active) setGames([]);
    });
    return () => { active = false; };
  }, [gameId]);

  function updateEdges() {
    const list = shelf.current;
    if (!list) return;
    setAtStart(list.scrollLeft <= 1);
    setAtEnd(list.scrollLeft + list.clientWidth >= list.scrollWidth - 1);
  }

  useEffect(() => {
    const list = shelf.current;
    if (!list) return;
    const observer = new ResizeObserver(updateEdges);
    observer.observe(list);
    return () => observer.disconnect();
  }, [games]);

  function move(direction: number) {
    const list = shelf.current;
    if (list) list.scrollBy({ left: direction * list.clientWidth * 0.85 });
  }

  if (!games) return <p className="game-profile-message" role="status">Finding similar games…</p>;
  if (!games.length) return null;

  return (
    <section className="game-recommendations" aria-labelledby={headingId}>
      <header>
        <div>
          <p className="eyebrow">Discover</p>
          <h2 id={headingId}>Similar to {gameTitle}</h2>
        </div>
        {(!atStart || !atEnd) && (
          <div className="game-recommendations__controls">
            <button type="button" aria-label="Previous games" disabled={atStart} onClick={() => move(-1)}>
              <FontAwesomeIcon icon={faChevronLeft} aria-hidden="true" />
            </button>
            <button type="button" aria-label="Next games" disabled={atEnd} onClick={() => move(1)}>
              <FontAwesomeIcon icon={faChevronRight} aria-hidden="true" />
            </button>
          </div>
        )}
      </header>
      <ul className="game-recommendations__shelf" ref={shelf} onScroll={updateEdges}>
        {games.map(game => {
          const year = game.releaseDate?.match(/^\d{4}/)?.[0];
          return (
            <li key={game.id}>
              <Link to={`/search?query=${encodeURIComponent(game.title)}`}>
                <GameCover src={game.coverUrl} lazy />
                <h3><span className="sr-only">Search for </span>{game.title}</h3>
                <span>
                  {game.platformId === PLATFORM_IDS.NINTENDO_SWITCH_2 ? 'Switch 2' : 'Switch'}
                  {year && ` · ${year}`}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
