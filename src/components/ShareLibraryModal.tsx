import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faClipboard, faEye, faLink, faXmark } from '@fortawesome/free-solid-svg-icons';
import { useToast } from '../contexts/ToastContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  disableSharing, enableSharing, getShareProfile, getUserProfile, updateDisplayName, updateSharePrivacy,
} from '../services/database';
import type { ShareProfile } from '../types';
import { ModalOverlay } from './ModalOverlay';
import './AddGameModal.css';
import '../pages/Friends.css';

interface ShareLibraryModalProps {
  userId: string;
  onClose: () => void;
  onSharingEnabled?: () => void;
}

export function SocialAvatar({ name, src }: { name: string; src?: string }) {
  return (
    <span className="social-avatar" aria-hidden="true">
      {Array.from(name.trim())[0]?.toUpperCase() || '?'}
      {src && <img key={src} src={src} alt="" loading="lazy" referrerPolicy="no-referrer"
        onError={event => { event.currentTarget.hidden = true; }} />}
    </span>
  );
}

export function ShareLibraryModal(props: ShareLibraryModalProps) {
  const online = useOnlineStatus();
  const { onClose } = props;
  useEffect(() => {
    if (!online) onClose();
  }, [online, onClose]);
  return online && <SharingSettings key={props.userId} {...props} />;
}

function SharingSettings({ userId, onClose, onSharingEnabled }: ShareLibraryModalProps) {
  const navigate = useNavigate();
  const toast = useToast();
  const panel = useRef<HTMLDivElement>(null);
  const [profile, setProfile] = useState<ShareProfile | null>(null);
  const [name, setName] = useState('');
  const [draft, setDraft] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const canRespond = () => navigator.onLine && panel.current?.isConnected;

  useEffect(() => {
    let current = true;
    Promise.all([getShareProfile(userId, { throwOnError: true }), getUserProfile(userId)])
      .then(([sharing, user]) => {
        if (!current || !navigator.onLine) return;
        setProfile(sharing);
        setName(user?.displayName || '');
        setState('ready');
      })
      .catch(() => {
        if (current && navigator.onLine) setState('error');
      });
    return () => { current = false; };
  }, [userId]);

  const url = `${window.location.origin}${import.meta.env.BASE_URL}shared/${profile?.shareId}`;

  async function saveProfile(setting: 'enabled' | 'showDisplayName' | 'showAvatar') {
    if (busy || !canRespond()) return;
    setBusy(true);
    try {
      let updated: ShareProfile | null;
      if (setting === 'enabled') {
        if (profile?.enabled) {
          updated = await disableSharing(userId) ? { ...profile, enabled: false } : null;
        } else {
          updated = await enableSharing(userId);
        }
      } else {
        if (!profile?.enabled) return;
        updated = await updateSharePrivacy(userId, { [setting]: !profile[setting] });
      }
      if (!canRespond()) return;
      if (!updated) throw new Error();
      setProfile(updated);
      if (setting === 'enabled') {
        setCopied(false);
        window.dispatchEvent(new Event('library-sharing-changed'));
        if (updated.enabled) onSharingEnabled?.();
        toast.success(updated.enabled ? 'Sharing enabled' : 'Your library is now private');
      } else {
        toast.success('Privacy settings updated');
      }
    } catch {
      if (canRespond()) toast.error('Unable to update sharing settings. Please try again.');
    } finally {
      if (canRespond()) setBusy(false);
    }
  }

  async function saveName(event: React.FormEvent) {
    event.preventDefault();
    if (!canRespond() || busy || !draft?.trim()) return;
    setBusy(true);
    try {
      const saved = await updateDisplayName(userId, draft.trim());
      if (!canRespond()) return;
      if (!saved) throw new Error();
      setName(draft.trim());
      setDraft(null);
      toast.success('Display name updated');
    } catch {
      if (canRespond()) toast.error('Unable to update display name. Please try again.');
    } finally {
      if (canRespond()) setBusy(false);
    }
  }

  async function copyLink() {
    if (!canRespond()) return;
    try {
      await navigator.clipboard.writeText(url);
      if (canRespond()) setCopied(true);
    } catch {
      if (canRespond()) toast.error('Select and copy the link manually.');
    }
  }

  return (
    <ModalOverlay onClose={onClose} aria-labelledby="share-modal-title">
      <div className="modal social-dialog" ref={panel}>
        <header className="modal-header">
          <h2 id="share-modal-title"><FontAwesomeIcon icon={faLink} /> Share your library</h2>
          <button onClick={onClose} className="modal-close" aria-label="Close"><FontAwesomeIcon icon={faXmark} /></button>
        </header>
        <div className="modal-form">
          {state === 'loading' && <p role="status">Loading sharing settings…</p>}
          {state === 'error' && <p role="alert">Unable to load sharing settings. Close and try again.</p>}
          {state === 'ready' && (
            <>
              <div className="social-dialog-row">
                <strong>{profile?.enabled ? 'Sharing is on' : 'Your library is private'}</strong>
                <button className={`social-button ${!profile?.enabled ? 'social-primary' : ''}`} disabled={busy}
                  onClick={() => saveProfile('enabled')} aria-describedby="share-help">
                  {profile?.enabled ? 'Stop sharing' : 'Enable sharing'}
                </button>
              </div>
              <p id="share-help">
                Anyone with your link can view your games, follow you and compare libraries.
                {!profile && ' Your display name and avatar are shown by default.'}
              </p>
              {profile?.enabled && (
                <>
                  <div className="form-group">
                    <label htmlFor="share-link">Share link</label>
                    <div className="social-dialog-row">
                      <input id="share-link" value={url} readOnly onFocus={event => event.currentTarget.select()} />
                      <button className="social-button social-primary" onClick={copyLink} disabled={busy}>
                        <FontAwesomeIcon icon={copied ? faCheck : faClipboard} /> {copied ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                  <fieldset disabled={busy}>
                    <legend>Privacy</legend>
                    <label className="social-privacy" htmlFor="show-name">
                      <input type="checkbox" id="show-name" checked={profile.showDisplayName} onChange={() => saveProfile('showDisplayName')} />
                      Show my display name
                    </label>
                    <label className="social-privacy" htmlFor="show-avatar">
                      <input type="checkbox" id="show-avatar" checked={profile.showAvatar} onChange={() => saveProfile('showAvatar')} />
                      Show my avatar
                    </label>
                  </fieldset>
                </>
              )}
              {draft === null ? (
                <div className="social-dialog-row">
                  <strong>Display name: {name || 'Not set'}</strong>
                  <button className="social-button" disabled={busy} onClick={() => setDraft(name)}>Edit name</button>
                </div>
              ) : (
                <form className="form-group" onSubmit={saveName}>
                  <label htmlFor="share-name">Display name *</label>
                  <input id="share-name" autoFocus value={draft} onChange={event => setDraft(event.target.value)}
                    required aria-required="true" pattern=".*\S.*" title="Enter a name, not just spaces" disabled={busy} />
                  <div className="social-actions">
                    <button className="social-button" type="button" disabled={busy} onClick={() => setDraft(null)}>Cancel</button>
                    <button className="social-button social-primary" disabled={busy}>Save name</button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
        <div className="modal-actions">
          <button className="btn-cancel" onClick={onClose}>Close</button>
          {profile?.enabled && (
            <button className="btn-submit" disabled={busy} onClick={() => {
              if (!canRespond()) return;
              navigate(`/shared/${profile.shareId}`);
              onClose();
            }}>
              <FontAwesomeIcon icon={faEye} /> Preview library
            </button>
          )}
        </div>
      </div>
    </ModalOverlay>
  );
}
