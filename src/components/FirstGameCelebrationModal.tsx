import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTrophy, faUsers } from '@fortawesome/free-solid-svg-icons';
import { ModalOverlay } from './ModalOverlay';
import './FirstGameCelebrationModal.css';

interface FirstGameCelebrationModalProps {
  onEnableSharing: () => void;
  onDismiss: () => void;
  gameTitle: string;
}

export function FirstGameCelebrationModal({ onEnableSharing, onDismiss, gameTitle }: FirstGameCelebrationModalProps) {
  return (
    <ModalOverlay className="celebration-modal-overlay" onClose={onDismiss} aria-labelledby="celebration-title" aria-describedby="celebration-message">
      <div className="celebration-modal">
        <FontAwesomeIcon className="celebration-icon" icon={faTrophy} aria-hidden="true" />
        <h2 id="celebration-title">Your first game!</h2>
        <p id="celebration-message">
          <strong>{gameTitle}</strong> is now in your library. Want to share your collection with friends?
        </p>
        <div className="celebration-actions">
          <button onClick={onEnableSharing} aria-haspopup="dialog">
            <FontAwesomeIcon icon={faUsers} aria-hidden="true" /> Enable sharing
          </button>
          <button onClick={onDismiss}>Maybe later</button>
        </div>
      </div>
    </ModalOverlay>
  );
}
