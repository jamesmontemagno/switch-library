import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowLeft, faGamepad } from '@fortawesome/free-solid-svg-icons';
import { Button } from '../components/Button';
import { EditGameModal } from '../components/EditGameModal';
import { GameDetailsView } from '../components/GameDetailsModal';
import { GameRecommendations } from '../components/GameRecommendations';
import { useAuth } from '../hooks/useAuth';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useSEO } from '../hooks/useSEO';
import { loadGamesWithStatus, saveGame } from '../services/database';
import { logger } from '../services/logger';
import type { GameEntry } from '../types';
import './GameDetails.css';

export function GameDetails() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const online = useOnlineStatus();
  const lookup = location.state?.lookup === true;
  const [attempt, setAttempt] = useState(0);

  return (
    <div className="game-details">
      <button
        type="button"
        className="game-details__back"
        onClick={() => location.state?.fromLibrary ? navigate(-1) : navigate('/library')}
      >
        <FontAwesomeIcon icon={faArrowLeft} aria-hidden="true" />
        Back to library
      </button>
      {user && id && (
        <CollectionGame
          key={`${user.id}:${id}:${online}:${lookup}:${attempt}`}
          userId={user.id}
          id={id}
          online={online}
          lookup={lookup}
          onRetry={() => setAttempt(value => value + 1)}
        />
      )}
    </div>
  );
}

interface CollectionGameProps {
  userId: string;
  id: string;
  online: boolean;
  lookup: boolean;
  onRetry: () => void;
}

function CollectionGame({ userId, id, online, lookup, onRetry }: CollectionGameProps) {
  const [game, setGame] = useState<GameEntry>();
  const [source, setSource] = useState<'fresh' | 'cache' | 'missing'>();
  const [editing, setEditing] = useState(false);
  const [savingCover, setSavingCover] = useState(false);
  const stale = !online || source !== 'fresh';
  const readOnly = stale || lookup;

  useSEO({
    title: `${game?.title || 'Game details'} - My Switch Library`,
    description: game
      ? `View details for ${game.title} on ${game.platform}. ${game.completed ? 'Completed' : 'In your library'}.`
      : 'View game details from your Nintendo Switch library.',
  });

  useEffect(() => {
    let active = true;
    loadGamesWithStatus(userId).then(result => {
      if (!active) return;
      setGame(result.games.find(item => item.id === id));
      setSource(result.source);
    }).catch(error => {
      logger.error('Could not load collection entry', error);
      if (active) setSource('missing');
    });
    return () => { active = false; };
  }, [userId, id]);

  async function saveCover(coverUrl: string) {
    if (readOnly || !navigator.onLine || !game || game.coverUrl || editing) return;
    setSavingCover(true);
    try {
      const savedGame = await saveGame({ ...game, coverUrl });
      if (savedGame) setGame(savedGame);
    } catch (error) {
      logger.error('Could not save missing cover', error);
    } finally {
      setSavingCover(false);
    }
  }

  async function handleEdit(updatedGame: GameEntry) {
    if (readOnly || !navigator.onLine) throw new Error('The collection is read-only.');
    const savedGame = await saveGame(updatedGame);
    if (!savedGame) throw new Error('The game could not be saved.');
    setGame(savedGame);
    setEditing(false);
  }

  if (!source) return <p className="game-profile-message" role="status">Loading game details…</p>;

  if (!game) {
    return (
      <div className="game-details__missing" role="status">
        <FontAwesomeIcon icon={faGamepad} aria-hidden="true" />
        <h1>{stale ? 'Game unavailable' : 'Game not found'}</h1>
        <p>
          {!stale
            ? 'This game is not in your library.'
            : online
              ? 'We couldn’t load your library. There’s no saved copy of this game on this device.'
              : 'You’re offline and this game isn’t saved on this device. Reconnect to load it.'}
        </p>
        {online && stale && <Button onClick={onRetry}>Try again</Button>}
      </div>
    );
  }

  return (
    <>
      {stale ? (
        <div className="game-details__notice" role="status">
          <span>
            <strong>{online ? 'Couldn’t refresh your library.' : 'You’re offline.'}</strong>{' '}
            These saved details may be out of date. Editing and catalog information are unavailable.
          </span>
          {online && <Button variant="secondary" size="sm" onClick={onRetry}>Retry</Button>}
        </div>
      ) : lookup && (
        <div className="game-details__notice game-details__notice--store" role="status">
          <span><strong>Store mode.</strong> You’re viewing a read-only copy. Exit store mode in your library to make changes.</span>
        </div>
      )}
      <GameDetailsView
        entry={game}
        gameId={game.thegamesdbId}
        readOnly={readOnly}
        savingCover={savingCover}
        onEdit={lookup ? undefined : () => setEditing(true)}
        onCoverFound={saveCover}
      />
      {!readOnly && game.thegamesdbId != null && (
        <GameRecommendations gameId={game.thegamesdbId} gameTitle={game.title} />
      )}
      {editing && <EditGameModal game={game} onClose={() => setEditing(false)} onSave={handleEdit} />}
    </>
  );
}
