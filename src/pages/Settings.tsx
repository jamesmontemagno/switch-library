import { useEffect, useState, type FormEvent } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowRightFromBracket, faLock, faShareNodes, faXmark } from '@fortawesome/free-solid-svg-icons';
import { useAuth } from '../hooks/useAuth';
import { usePreferences } from '../hooks/usePreferences';
import { useSEO } from '../hooks/useSEO';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { deleteUserAccount, getShareProfile, getUserProfile, updateDisplayName } from '../services/database';
import { isSupabaseConfigured } from '../services/supabase';
import { ShareLibraryModal } from '../components/ShareLibraryModal';
import { ModalOverlay } from '../components/ModalOverlay';
import { Button } from '../components/Button';
import type { User } from '../types';
import '../components/AddGameModal.css';
import './Settings.css';

const demo = !isSupabaseConfigured();

export function Settings() {
  const { user, logout } = useAuth();
  const online = useOnlineStatus();
  const [signingOut, setSigningOut] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);

  useSEO({
    title: 'Settings - My Switch Library',
    description: 'Manage your profile, appearance, sharing settings, and account preferences',
  });

  const signOut = async () => {
    setSigningOut(true);
    setLogoutFailed(false);
    try {
      await logout();
    } catch {
      setLogoutFailed(true);
      setSigningOut(false);
    }
  };

  if (!user) return null;

  return (
    <div className="settings-page">
      <header className="settings-heading">
        <div>
          <p className="eyebrow">My Switch Library</p>
          <h1>Settings</h1>
        </div>
        <Button variant="secondary" icon={<FontAwesomeIcon icon={faArrowRightFromBracket} />}
          loading={signingOut} onClick={signOut}>Sign out</Button>
      </header>
      {logoutFailed && <p role="alert">Couldn’t sign out. Please try again.</p>}
      {!online && (
        <p className="settings-notice" role="status">
          You’re offline. You can still change your theme or sign out. Reconnect to manage your profile, sharing or account.
        </p>
      )}
      <div className="settings-layout">
        <Profile key={`${user.id}:${online}`} user={user} online={online} />
        <div className="settings-preferences">
          <Appearance />
          <Account key={`${user.id}:${online}`} online={online} />
        </div>
      </div>
    </div>
  );
}

function Profile({ user, online }: { user: User; online: boolean }) {
  const [profile, setProfile] = useState<{ name: string; sharing: boolean } | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [showSharing, setShowSharing] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const name = profile?.name || user.displayName || user.login;

  useEffect(() => {
    if (!online || !navigator.onLine || showSharing) return;
    let current = true;
    const refresh = () => setRevision(previous => previous + 1);
    window.addEventListener('library-sharing-changed', refresh);
    Promise.all([
      getUserProfile(user.id, { throwOnError: true }),
      getShareProfile(user.id, { throwOnError: true }),
    ]).then(([person, sharing]) => {
      if (!current) return;
      setProfile({ name: person?.displayName || '', sharing: !!sharing?.enabled });
      setLoadFailed(false);
    }).catch(() => {
      if (current) setLoadFailed(true);
    });
    return () => {
      current = false;
      window.removeEventListener('library-sharing-changed', refresh);
    };
  }, [online, user.id, showSharing, revision]);

  const saveName = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!online || !navigator.onLine || !profile || !draft?.trim() || saving) return;
    setSaving(true);
    setSaveFailed(false);
    try {
      if (!await updateDisplayName(user.id, draft.trim())) {
        setSaveFailed(true);
        return;
      }
      setProfile({ ...profile, name: draft.trim() });
      setDraft(null);
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="settings-panel settings-profile">
      <section>
        <h2>Profile</h2>
        <div className="settings-person">
          <span aria-hidden="true">{Array.from(name.trim())[0]?.toUpperCase() || '?'}</span>
          <div>
            <strong>{name}</strong>
            <p>{user.email || (demo ? 'Local demo' : 'Email unavailable')}</p>
          </div>
        </div>
        {loadFailed && (
          <div>
            <p role="alert">Couldn’t load your profile and sharing status.</p>
            <Button variant="secondary" onClick={() => {
              setLoadFailed(false);
              setProfile(null);
              setRevision(previous => previous + 1);
            }}>Try again</Button>
          </div>
        )}
        {online && !profile && !loadFailed && <p role="status">Loading your profile…</p>}
        {demo ? (
          <p>Demo games stay in this browser. Signing out ends access to this demo library.</p>
        ) : draft === null ? (
          <Button variant="secondary" disabled={!online || !profile || loadFailed}
            onClick={() => setDraft(name)}>Edit display name</Button>
        ) : (
          <form onSubmit={saveName}>
            <label htmlFor="settings-name">Display name *</label>
            <input
              id="settings-name" value={draft} autoFocus autoComplete="nickname"
              onChange={event => setDraft(event.target.value)} disabled={saving}
              required aria-required="true" pattern=".*\S.*" title="Enter a name, not just spaces."
            />
            {saveFailed && <p role="alert">Couldn’t save your display name. Try again.</p>}
            <div className="settings-actions">
              <Button type="submit" loading={saving}>Save</Button>
              <Button variant="secondary" disabled={saving} onClick={() => {
                setDraft(null);
                setSaveFailed(false);
              }}>Cancel</Button>
            </div>
          </form>
        )}
      </section>
      <section>
        <h2>Library sharing</h2>
        {profile && !loadFailed && (
          <strong className="settings-sharing">
            <FontAwesomeIcon icon={profile.sharing ? faShareNodes : faLock} aria-hidden="true" />
            {profile.sharing ? 'Sharing is on' : 'Private'}
          </strong>
        )}
        <p>{demo
          ? 'Demo links work in this browser only.'
          : 'Manage your share link and choose whether friends see your name and avatar.'}</p>
        <Button disabled={!online || draft !== null} aria-haspopup="dialog"
          onClick={() => { if (navigator.onLine) setShowSharing(true); }}>Manage sharing</Button>
      </section>
      {online && showSharing && <ShareLibraryModal userId={user.id} onClose={() => setShowSharing(false)} />}
    </div>
  );
}

const themes = [
  { value: 'light', label: 'Light', canvas: '#fafafc', ink: '#242633', accent: '#dc1835' },
  { value: 'dark', label: 'Dark', canvas: '#232531', ink: '#f5f3fb', accent: '#ff6479' },
  { value: 'nes', label: 'NES', canvas: '#cacacf', ink: '#25252a', accent: '#d9162c' },
  { value: 'famicom', label: 'Famicom', canvas: '#f9edcf', ink: '#82191a', accent: '#d5a21b' },
  { value: 'system', label: 'System', canvas: 'url(#system-preview)', ink: '#84889b', accent: '#db1531' },
] as const;

function Appearance() {
  const { theme, setTheme } = usePreferences();
  return (
    <section className="settings-panel">
      <h2>Appearance</h2>
      <p>Choose a theme for this browser. System follows your device.</p>
      <fieldset className="settings-themes">
        <legend className="sr-only">Theme</legend>
        {themes.map(option => (
          <label key={option.value} htmlFor={`theme-${option.value}`}>
            <svg viewBox="0 0 96 62" aria-hidden="true" role="img">
              {option.value === 'system' && (
                <linearGradient id="system-preview" x2="1" y2=".5">
                  <stop offset=".5" stopColor="#fafafc" /><stop offset=".5" stopColor="#232531" />
                </linearGradient>
              )}
              <rect width="96" height="62" fill={option.canvas} />
              <path d="M0 0h96v13H0z" fill={option.ink} />
              <path d="M0 0h23v13H0zM9 21h20v32H9z" fill={option.accent} />
              <path d="M38 21h20v32H38zm29 0h20v32H67z" fill={option.ink} opacity=".4" />
            </svg>
            <span>
              <input type="radio" name="theme" id={`theme-${option.value}`}
                checked={option.value === theme} onChange={() => setTheme(option.value)} />
              {option.label}
            </span>
          </label>
        ))}
      </fieldset>
    </section>
  );
}

function Account({ online }: { online: boolean }) {
  const { user, logout } = useAuth();
  const [confirm, setConfirm] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);

  const close = () => {
    if (deleting) return;
    setConfirm(null);
    setFailed(false);
  };

  const deleteAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || !online || !navigator.onLine || deleting || confirm !== 'DELETE') return;
    setDeleting(true);
    setFailed(false);
    try {
      if (await deleteUserAccount(user.id)) {
        await logout();
      } else {
        setFailed(true);
      }
    } catch {
      setFailed(true);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="settings-panel settings-account">
      <h2>Account</h2>
      <p>Permanently remove your library, profile and sharing data. This cannot be undone.</p>
      <Button variant="secondary" disabled={!online} onClick={() => {
        if (navigator.onLine) setConfirm('');
      }} aria-haspopup="dialog">Delete account data</Button>
      {online && confirm !== null && (
        <ModalOverlay onClose={close} aria-labelledby="settings-delete-title" aria-describedby="settings-delete-warning">
          <form className="delete-confirmation-modal" onSubmit={deleteAccount}>
            <header className="modal-header">
              <h2 id="settings-delete-title">Delete account data?</h2>
              <button type="button" className="modal-close" onClick={close} disabled={deleting} aria-label="Close">
                <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
              </button>
            </header>
            <div className="modal-content">
              <p id="settings-delete-warning">
                This permanently removes your games, notes, profile and sharing links, then signs you out.
                {!demo && ' Your sign-in account itself will remain.'}
              </p>
              <p className="warning-text">This cannot be undone.</p>
              <div className="form-group">
                <label htmlFor="settings-confirm">Type DELETE to confirm *</label>
                <input id="settings-confirm" autoComplete="off" autoFocus required aria-required="true"
                  disabled={deleting} value={confirm} onChange={event => setConfirm(event.target.value)} />
              </div>
              {failed && <p role="alert">Couldn’t complete deletion. Please try again or contact support.</p>}
            </div>
            <div className="modal-actions">
              <button type="button" className="btn-cancel" onClick={close} disabled={deleting}>Cancel</button>
              <button type="submit" className="btn-delete" disabled={deleting || confirm !== 'DELETE'}>
                {deleting ? 'Deleting…' : 'Delete account data'}
              </button>
            </div>
          </form>
        </ModalOverlay>
      )}
    </section>
  );
}
