import { useState } from 'react';
import { removeFriend } from '../services/database';
import { useAuth } from '../hooks/useAuth';
import { ModalOverlay } from './ModalOverlay';
import './AddGameModal.css';

interface RemoveFriendModalProps {
  friendId: string;
  friendNickname: string;
  onClose: () => void;
  onRemove: () => void | Promise<void>;
}

export function RemoveFriendModal({ friendId, friendNickname, onClose, onRemove }: RemoveFriendModalProps) {
  const { user } = useAuth();
  const [isRemoving, setIsRemoving] = useState(false);
  const [error, setError] = useState('');

  const handleRemove = async (event: React.MouseEvent<HTMLButtonElement>) => {
    const trigger = event.currentTarget;
    if (!user || !navigator.onLine || isRemoving) return;

    setIsRemoving(true);
    setError('');

    try {
      const success = await removeFriend(user.id, friendId);
      if (!navigator.onLine || !trigger.isConnected) return;
      
      if (success) {
        await onRemove();
        if (navigator.onLine && trigger.isConnected) onClose();
      } else {
        setError('Failed to remove friend. Please try again.');
      }
    } catch {
      setError('Failed to remove friend. Please try again.');
    } finally {
      setIsRemoving(false);
    }
  };

  return (
    <ModalOverlay onClose={onClose} aria-labelledby="remove-friend-modal-title">
      <div className="modal social-dialog">
        <header className="modal-header">
          <h2 id="remove-friend-modal-title">Unfollow user?</h2>
          <button onClick={onClose} className="modal-close" aria-label="Close" disabled={isRemoving}>
            ✕
          </button>
        </header>
        <div className="modal-form">
          <p>
            This removes <strong>{friendNickname}</strong> and their nickname from your Following list.
            You’ll need their library link to follow them again.
          </p>

          {error && <p role="alert">{error}</p>}

          <div className="modal-actions">
            <button type="button" onClick={onClose} className="btn-cancel" disabled={isRemoving}>
              Cancel
            </button>
            <button
              type="button"
              onClick={handleRemove}
              className="btn-delete"
              disabled={isRemoving}
            >
              {isRemoving ? 'Unfollowing…' : 'Unfollow'}
            </button>
          </div>
        </div>
      </div>
    </ModalOverlay>
  );
}
