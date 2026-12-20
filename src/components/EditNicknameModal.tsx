import { useState } from 'react';
import { updateFriendNickname } from '../services/database';
import { useAuth } from '../hooks/useAuth';
import { ModalOverlay } from './ModalOverlay';
import './AddGameModal.css';

interface EditNicknameModalProps {
  friendId: string;
  currentNickname: string;
  onClose: () => void;
  onUpdate: () => void | Promise<void>;
}

export function EditNicknameModal({ friendId, currentNickname, onClose, onUpdate }: EditNicknameModalProps) {
  const { user } = useAuth();
  const [nickname, setNickname] = useState(currentNickname);
  const [isUpdating, setIsUpdating] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!user || !navigator.onLine || isUpdating) return;

    const trimmedNickname = nickname.trim();
    if (!trimmedNickname || trimmedNickname.length > 50) {
      setError('Enter a nickname between 1 and 50 characters.');
      form.querySelector('input')?.focus();
      return;
    }

    setIsUpdating(true);
    setError('');

    try {
      const success = await updateFriendNickname(user.id, friendId, trimmedNickname);
      if (!navigator.onLine || !form.isConnected) return;
      
      if (success) {
        await onUpdate();
        if (navigator.onLine && form.isConnected) onClose();
      } else {
        setError('Failed to update nickname. Please try again.');
      }
    } catch {
      setError('Failed to update nickname. Please try again.');
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <ModalOverlay onClose={onClose} aria-labelledby="edit-nickname-modal-title">
      <div className="modal social-dialog">
        <header className="modal-header">
          <h2 id="edit-nickname-modal-title">Edit Nickname</h2>
          <button onClick={onClose} className="modal-close" aria-label="Close" disabled={isUpdating}>
            ✕
          </button>
        </header>
        <form onSubmit={handleSubmit} className="modal-form">
          <div className="form-group">
            <label htmlFor="nickname">
              Nickname * ({nickname.length}/50)
            </label>
            <input
              id="nickname"
              type="text"
              value={nickname}
              onChange={(e) => { setNickname(e.target.value); setError(''); }}
              placeholder="Enter a nickname"
              required
              aria-required="true"
              aria-invalid={!!error}
              aria-describedby={error ? 'nickname-error' : undefined}
              maxLength={50}
              autoFocus
              disabled={isUpdating}
            />
          </div>

          {error && <p id="nickname-error" role="alert">{error}</p>}

          <div className="modal-actions">
            <button type="button" onClick={onClose} className="btn-cancel" disabled={isUpdating}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn-submit"
              disabled={isUpdating || nickname.trim() === currentNickname}
            >
              {isUpdating ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </ModalOverlay>
  );
}
