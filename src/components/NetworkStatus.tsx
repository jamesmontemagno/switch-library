import { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCloud, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import './NetworkStatus.css';

export function NetworkStatus() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [showOfflineBanner, setShowOfflineBanner] = useState(!navigator.onLine);

  useEffect(() => {
    let timer: number;
    const handleOnline = () => {
      setIsOnline(true);
      setShowOfflineBanner(true);
      clearTimeout(timer);
      timer = window.setTimeout(() => setShowOfflineBanner(false), 3000);
    };

    const handleOffline = () => {
      clearTimeout(timer);
      setIsOnline(false);
      setShowOfflineBanner(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (!showOfflineBanner) {
    return null;
  }

  return (
    <div 
      className="network-status" 
      role="status" 
      aria-live="polite"
      aria-label={isOnline ? 'You are online' : 'You are offline'}
    >
      <div className="network-status-content">
        <FontAwesomeIcon 
          icon={isOnline ? faCloud : faTriangleExclamation} 
          className="network-status-icon"
          aria-hidden="true"
        />
        <span className="network-status-text">
          {isOnline ? (
            'Back online'
          ) : (
            'Offline · Saved data is read-only and may be out of date.'
          )}
        </span>
      </div>
    </div>
  );
}
