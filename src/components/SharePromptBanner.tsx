import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faUsers, faXmark } from '@fortawesome/free-solid-svg-icons';
import './SharePromptBanner.css';

interface SharePromptBannerProps {
  onShareClick: () => void;
  onDismiss: () => void;
}

export function SharePromptBanner({ onShareClick, onDismiss }: SharePromptBannerProps) {
  return (
    <aside className="share-prompt-banner">
      <FontAwesomeIcon icon={faUsers} />
      <span>Compare collections with friends. <button onClick={onShareClick}>Set up sharing</button></span>
      <button onClick={onDismiss} aria-label="Dismiss sharing prompt">
        <FontAwesomeIcon icon={faXmark} />
      </button>
    </aside>
  );
}
