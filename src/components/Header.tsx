import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { getShareProfile } from '../services/database';
import { ShareLibraryModal } from './ShareLibraryModal';
import { BottomNavigation } from './BottomNavigation';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faGear, faShareNodes } from '@fortawesome/free-solid-svg-icons';
import type { ShareProfile } from '../types';
import './Header.css';

// Simple MD5-like hash for Gravatar (Note: For production, use a proper MD5 library)
async function getMD5Hash(text: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('').substring(0, 32);
}

// Generate Gravatar URL from email
async function getGravatarUrl(email: string | undefined): Promise<string> {
  if (!email) return '';
  
  try {
    const hash = await getMD5Hash(email.toLowerCase().trim());
    return `https://www.gravatar.com/avatar/${hash}?d=404&s=36`;
  } catch {
    return '';
  }
}

export function Header() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const online = useOnlineStatus();
  const [avatarError, setAvatarError] = useState(false);
  const [shareProfile, setShareProfile] = useState<ShareProfile | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);

  // Load share profile when authenticated
  useEffect(() => {
    let active = true;
    const loadShareProfile = async () => {
      if (user && online) {
        try {
          const profile = await getShareProfile(user.id);
          if (active) setShareProfile(profile);
        } catch (error) {
          console.error('Failed to load share profile:', error);
        }
      } else {
        setShareProfile(null);
        setShowShareModal(false);
      }
    };
    loadShareProfile();
    return () => { active = false; };
  }, [user, online]);

  const handleSharingEnabled = async () => {
    // Refresh share profile after enabling
    if (user && online) {
      try {
        const updatedProfile = await getShareProfile(user.id);
        setShareProfile(updatedProfile);
      } catch (error) {
        console.error('Failed to refresh share profile:', error);
      }
    }
  };

  // Use user avatar or fallback to person icon
  const avatarUrl = user?.avatarUrl || '';
  const showPersonIcon = !avatarUrl || avatarError;

  return (
    <header className="site-header">
      <div className="header-content">
        <Link to="/" className="site-logo">
          <img src={`${import.meta.env.BASE_URL}android-chrome-192x192.png`} alt="" width="44" height="44" />
          <span>My Switch Library</span>
        </Link>

        {isAuthenticated && <BottomNavigation />}

        <div className="auth-section">
          {isAuthenticated && online && (
            <button
              onClick={() => setShowShareModal(true)}
              className="header-share"
              aria-label="Share library"
              title={shareProfile?.enabled ? 'Sharing enabled' : 'Share your library'}
            >
              <FontAwesomeIcon icon={faShareNodes} />
              <span>Share</span>
            </button>
          )}
          {isLoading ? (
            <span className="auth-loading">Loading...</span>
          ) : isAuthenticated && user ? (
            <Link to="/settings" className="header-profile" aria-label="Settings" title="Settings">
              {showPersonIcon ? (
                <FontAwesomeIcon icon={faGear} />
              ) : (
                <img 
                  src={avatarUrl} 
                  alt=""
                  onError={async (e) => {
                    const avatar = e.currentTarget;
                    const gravatarUrl = await getGravatarUrl(user.email);
                    if (online && gravatarUrl && avatar.src !== gravatarUrl) {
                      avatar.src = gravatarUrl;
                    } else {
                      // If Gravatar also fails, show the person icon
                      setAvatarError(true);
                    }
                  }}
                />
              )}
            </Link>
          ) : online && (
            <Link to="/auth" className="btn btn-primary">
              Sign In
            </Link>
          )}
        </div>
      </div>

      {/* Share Library Modal */}
      {online && showShareModal && user && (
        <ShareLibraryModal 
          userId={user.id} 
          onClose={() => setShowShareModal(false)}
          onSharingEnabled={handleSharingEnabled}
        />
      )}
    </header>
  );
}
