import { useId, useRef, useState, type FormEvent } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBox, faCloud, faStar, faTrophy, faXmark } from '@fortawesome/free-solid-svg-icons';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { logger } from '../services/logger';
import type { Format, GameCondition, GameEntry, GameStatus, Platform } from '../types';
import { Button } from './Button';
import { ModalOverlay } from './ModalOverlay';
import './AddGameModal.css';

interface EditGameModalProps {
  game: GameEntry;
  onClose: () => void;
  onSave: (game: GameEntry) => void | Promise<void>;
}

interface GameEntryDialogProps {
  game?: GameEntry;
  onClose: () => void;
  onSubmit: (entry: Omit<GameEntry, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => void | Promise<void>;
}

export function EditGameModal({ game, onClose, onSave }: EditGameModalProps) {
  return (
    <GameEntryDialog
      game={game}
      onClose={onClose}
      onSubmit={entry => onSave({ ...game, ...entry, updatedAt: new Date().toISOString() })}
    />
  );
}

export function GameEntryDialog({ game, onClose, onSubmit }: GameEntryDialogProps) {
  const id = useId();
  const isOnline = useOnlineStatus();
  const titleInput = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(game?.title ?? '');
  const [platform, setPlatform] = useState<Platform>(game?.platform ?? 'Nintendo Switch');
  const [format, setFormat] = useState<Format>(game?.format ?? 'Physical');
  const [status, setStatus] = useState<GameStatus>(game?.status ?? 'Owned');
  const [condition, setCondition] = useState<GameCondition | ''>(game?.condition ?? '');
  const [notes, setNotes] = useState(game?.notes ?? '');
  const [purchaseDate, setPurchaseDate] = useState(game?.purchaseDate ?? '');
  const [completed, setCompleted] = useState(game?.completed ?? false);
  const [completedDate, setCompletedDate] = useState(game?.completedDate ?? '');
  const [isFavorite, setIsFavorite] = useState(game?.isFavorite ?? false);
  const [titleError, setTitleError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !isOnline || !navigator.onLine) return;
    if (!title.trim()) {
      setTitleError(true);
      titleInput.current?.focus();
      return;
    }

    setSaveError(false);
    setSaving(true);
    try {
      await onSubmit({
        title: title.trim(),
        platform,
        format,
        status,
        condition: condition || undefined,
        notes: notes.trim() || undefined,
        purchaseDate: purchaseDate || undefined,
        completed,
        completedDate: completed && completedDate ? completedDate : undefined,
        isFavorite,
      });
    } catch (error) {
      logger.error('Could not save collection entry', error);
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  }

  const details = (
    <>
      <div className="form-row">
        <div className="form-group">
          <label htmlFor={`${id}-status`}>Status</label>
          <select id={`${id}-status`} value={status} onChange={e => setStatus(e.target.value as GameStatus)}>
            <option>Owned</option>
            <option>Wishlist</option>
            <option>Borrowed</option>
            <option>Lent</option>
            <option>Sold</option>
          </select>
        </div>
        <div className="form-group">
          <label htmlFor={`${id}-condition`}>Condition</label>
          <select id={`${id}-condition`} value={condition} onChange={e => setCondition(e.target.value as GameCondition | '')}>
            <option value="">Not specified</option>
            <option>New</option>
            <option>Like New</option>
            <option>Good</option>
            <option>Fair</option>
            <option>Poor</option>
          </select>
        </div>
      </div>
      <div className="entry-checks">
        <label htmlFor={`${id}-completed`}>
          <input
            id={`${id}-completed`}
            type="checkbox"
            checked={completed}
            onChange={e => {
              setCompleted(e.target.checked);
              if (!e.target.checked) setCompletedDate('');
            }}
          />
          <FontAwesomeIcon icon={faTrophy} aria-hidden="true" /> Completed
        </label>
        <label htmlFor={`${id}-favorite`}>
          <input
            id={`${id}-favorite`}
            type="checkbox"
            checked={isFavorite}
            onChange={e => setIsFavorite(e.target.checked)}
          />
          <FontAwesomeIcon icon={faStar} aria-hidden="true" /> Favorite
        </label>
      </div>
      <div className="form-row">
        <div className="form-group">
          <label htmlFor={`${id}-purchase`}>Purchase date</label>
          <input id={`${id}-purchase`} type="date" value={purchaseDate} onChange={e => setPurchaseDate(e.target.value)} />
        </div>
        {completed && (
          <div className="form-group">
            <label htmlFor={`${id}-completion`}>Completion date</label>
            <input id={`${id}-completion`} type="date" value={completedDate} onChange={e => setCompletedDate(e.target.value)} />
          </div>
        )}
      </div>
      <div className="form-group">
        <label htmlFor={`${id}-notes`}>Notes</label>
        <textarea
          id={`${id}-notes`}
          value={notes}
          onChange={e => setNotes(e.target.value)}
          placeholder="Where you left off, who borrowed it…"
          rows={3}
        />
      </div>
    </>
  );

  return (
    <ModalOverlay onClose={onClose} aria-labelledby={`${id}-title`}>
      <div className="modal game-entry-dialog">
        <header className="modal-header">
          <div>
            <span className="eyebrow">My library</span>
            <h2 id={`${id}-title`}>{game ? 'Edit game' : 'Add game manually'}</h2>
          </div>
          <button type="button" onClick={onClose} className="modal-close" aria-label="Close">
            <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
          </button>
        </header>
        <form onSubmit={handleSubmit} aria-busy={saving}>
          <fieldset className="modal-form entry-fields" disabled={saving || !isOnline}>
            <legend className="sr-only">Game details</legend>
            <div className="form-group">
              <label htmlFor={`${id}-game`}>Game title *</label>
              <input
                ref={titleInput}
                id={`${id}-game`}
                type="text"
                value={title}
                onChange={e => {
                  setTitle(e.target.value);
                  if (e.target.value.trim()) setTitleError(false);
                }}
                onInvalid={() => setTitleError(true)}
                placeholder="Enter game title"
                required
                aria-required="true"
                aria-invalid={titleError || undefined}
                aria-describedby={titleError ? `${id}-required` : undefined}
                autoFocus
              />
              {titleError && <p id={`${id}-required`} role="alert" className="entry-error">Enter a game title.</p>}
            </div>
            <div className="form-row">
              <fieldset className="form-group entry-choice">
                <legend>Platform</legend>
                <div>
                  {(['Nintendo Switch', 'Nintendo Switch 2'] as const).map((value, index) => (
                    <label key={value} htmlFor={`${id}-platform-${index}`}>
                      <input
                        type="radio"
                        id={`${id}-platform-${index}`}
                        name={`${id}-platform`}
                        checked={platform === value}
                        onChange={() => setPlatform(value)}
                      />
                      {value === 'Nintendo Switch' ? 'Switch' : 'Switch 2'}
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset className="form-group entry-choice">
                <legend>Format</legend>
                <div>
                  {(['Physical', 'Digital'] as const).map(value => (
                    <label key={value} htmlFor={`${id}-${value}`}>
                      <input
                        type="radio"
                        id={`${id}-${value}`}
                        name={`${id}-format`}
                        checked={format === value}
                        onChange={() => setFormat(value)}
                      />
                      <FontAwesomeIcon icon={value === 'Physical' ? faBox : faCloud} aria-hidden="true" />
                      {value}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
            {game ? details : (
              <details className="entry-optional">
                <summary>Additional details <span>(optional)</span></summary>
                {details}
              </details>
            )}
          </fieldset>
          <div className="modal-actions">
            {!isOnline ? (
              <p className="entry-error" role="status">You’re offline. Reconnect to save.</p>
            ) : saveError && (
              <p className="entry-error" role="alert">Couldn’t save this game. Please try again.</p>
            )}
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={saving} disabled={!isOnline}>
              {saving ? 'Saving…' : game ? 'Save changes' : 'Add game'}
            </Button>
          </div>
        </form>
      </div>
    </ModalOverlay>
  );
}
