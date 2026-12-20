import { useEffect, useState } from 'react';
import { followUser, getSharedUserProfile, isFollowing } from '../services/database';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../contexts/ToastContext';
import { ModalOverlay } from './ModalOverlay';
import { SocialAvatar } from './ShareLibraryModal';
import './AddGameModal.css';

interface AddFriendModalProps {
  onClose: () => void;
  onAdd: () => void | Promise<void>;
  prefilledShareId?: string;
  prefilledNickname?: string;
}

export function AddFriendModal({ onClose, onAdd, prefilledShareId, prefilledNickname }: AddFriendModalProps) {
  const { user } = useAuth();
  const toast = useToast();
  const [input, setInput] = useState(prefilledShareId || '');
  const [shareId, setShareId] = useState(prefilledShareId);
  const [nickname, setNickname] = useState(prefilledNickname || '');
  const [profile, setProfile] = useState<{ displayName: string; avatarUrl: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const checking = !!shareId && !profile;

  useEffect(() => {
    if (!user || !shareId || !navigator.onLine) return;
    let current = true;
    Promise.all([isFollowing(user.id, shareId), getSharedUserProfile(shareId)])
      .then(([following, shared]) => {
        if (!current || !navigator.onLine) return;
        if (following || !shared) {
          setShareId(undefined);
          setError(following ? 'You already follow this user.' : 'Library unavailable. Check the link or ask your friend to enable sharing.');
          return;
        }
        setProfile(shared);
        setNickname((shared.displayName || 'Anonymous').slice(0, 50));
      })
      .catch(() => {
        if (!current || !navigator.onLine) return;
        setShareId(undefined);
        setError('Unable to check this library. Please try again.');
      });
    return () => { current = false; };
  }, [shareId, user]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || checking || saving || !navigator.onLine) return;
    const form = event.currentTarget;
    setError('');
    if (!profile || !shareId) {
      const id = input.match(/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/i)?.[0];
      if (!id) {
        setError('Paste a full library link or share ID.');
        form.querySelector('input')?.focus();
        return;
      }
      setShareId(id);
      return;
    }
    setSaving(true);
    try {
      const result = await followUser(user.id, shareId, nickname.trim());
      if (!navigator.onLine || !form.isConnected) return;
      if (!result) {
        setError('Unable to follow this user. Check the link and try again.');
        return;
      }
      toast.success(`Now following ${result.nickname}`);
      await onAdd();
      if (navigator.onLine && form.isConnected) onClose();
    } catch (error) {
      if (navigator.onLine && form.isConnected) {
        setError(error instanceof Error ? error.message : 'Unable to follow this user. Please try again.');
      }
    } finally {
      if (navigator.onLine && form.isConnected) setSaving(false);
    }
  }

  return (
    <ModalOverlay onClose={onClose} aria-labelledby="add-friend-modal-title">
      <div className="modal social-dialog">
        <header className="modal-header">
          <h2 id="add-friend-modal-title">Follow user</h2>
          <button onClick={onClose} className="modal-close" aria-label="Close">×</button>
        </header>
        <form onSubmit={submit} className="modal-form">
          <div className="form-group">
            <label htmlFor="share-input">Share URL or ID *</label>
            <input id="share-input" type="text" value={input} required aria-required="true"
              autoFocus={!prefilledShareId} disabled={saving} placeholder="Paste a library link"
              aria-invalid={!!error && !profile} aria-describedby={error ? 'follow-error' : undefined}
              onChange={event => {
                setInput(event.target.value);
                setShareId(undefined);
                setProfile(null);
                setError('');
              }} />
          </div>
          {checking && <p role="status">Checking library…</p>}
          {profile && (
            <>
              <div className="social-dialog-row" role="status">
                <SocialAvatar name={profile.displayName || 'Anonymous'} src={profile.avatarUrl} />
                <strong>{profile.displayName || 'Anonymous'}</strong>
              </div>
              <div className="form-group">
                <label htmlFor="nickname">Nickname * ({nickname.length}/50)</label>
                <input id="nickname" value={nickname} onChange={event => setNickname(event.target.value)}
                  required aria-required="true" maxLength={50} pattern=".*\S.*" title="Enter a nickname, not just spaces"
                  autoFocus disabled={saving} aria-describedby="nickname-help" />
                <small id="nickname-help">The name you’ll see in your Following list.</small>
              </div>
            </>
          )}
          {error && <p role="alert" id="follow-error">{error}</p>}
          <div className="modal-actions">
            <button className="btn-cancel" type="button" onClick={onClose}>Cancel</button>
            <button className="btn-submit" disabled={checking || saving}>
              {saving ? 'Following…' : profile ? 'Follow' : 'Check link'}
            </button>
          </div>
        </form>
      </div>
    </ModalOverlay>
  );
}
