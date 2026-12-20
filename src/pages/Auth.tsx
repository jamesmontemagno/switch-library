import { useRef, useState, type FormEvent } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faGamepad } from '@fortawesome/free-solid-svg-icons';
import { Button } from '../components/Button';
import { useAuth } from '../hooks/useAuth';
import { useSEO } from '../hooks/useSEO';
import { isSupabaseConfigured } from '../services/supabase';
import './Auth.css';

type AuthMode = 'signin' | 'signup' | 'reset';
type AuthField = 'email' | 'password' | 'confirmPassword';

const demo = !isSupabaseConfigured();
const headings = {
  signin: 'Welcome back',
  signup: 'Create an account',
  reset: 'Reset your password',
};
const actions = {
  signin: 'Sign in',
  signup: 'Create account',
  reset: 'Send reset link',
};

// Password validation helper function
function validatePassword(password: string): string | null {
  if (password.length < 8) {
    return 'Password must be at least 8 characters';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must contain at least one uppercase letter';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must contain at least one lowercase letter';
  }
  if (!/[0-9]/.test(password)) {
    return 'Password must contain at least one digit';
  }
  if (!/[!@#$%^&*()_+\-=[\]{}';:"\\|,.<>/?]/.test(password)) {
    return 'Password must contain at least one symbol';
  }
  return null;
}

export function Auth() {
  const [searchParams, setSearchParams] = useSearchParams();
  const mode: AuthMode = searchParams.get('reset') === 'true'
    ? 'reset' : searchParams.get('mode') === 'signup' ? 'signup' : 'signin';
  const { login, loginWithEmail, signUpWithEmail, resetPassword, isAuthenticated, isLoading } = useAuth();
  const emailInput = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<{ message: string; field?: AuthField } | null>(null);
  const [success, setSuccess] = useState('');
  const [pending, setPending] = useState<'email' | 'provider' | null>(null);
  const busy = isLoading || !!pending;

  useSEO({
    title: `${mode === 'reset' ? 'Reset password' : actions[mode]} - My Switch Library`,
    description: `${headings[mode]} - Manage your Nintendo Switch library`,
  });

  if (isAuthenticated) return <Navigate to={searchParams.get('next') === 'calendar' ? '/calendar' : '/library'} replace />;

  const changeMode = (next: AuthMode) => {
    if (next === mode) return;
    const params = new URLSearchParams(searchParams);
    params.delete('mode');
    params.delete('reset');
    if (next === 'reset') params.set('reset', 'true');
    if (next === 'signup') params.set('mode', 'signup');
    setSearchParams(params, { replace: true });
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setError(null);
    setSuccess('');
    if (next === 'reset' || mode === 'reset') emailInput.current?.focus();
  };

  const handleProviderLogin = async () => {
    setPending('provider');
    setSuccess('');
    setError(null);
    try {
      await login();
    } catch {
      setError({ message: demo
        ? 'Couldn’t start the demo. Allow browser storage and try again.'
        : 'Couldn’t open GitHub. Try again or use your email.' });
    } finally {
      setPending(null);
    }
  };

  const handleEmailSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const invalid = (field: AuthField, message: string) => {
      setError({ field, message });
      form.querySelector<HTMLInputElement>(`#${field}`)?.focus();
    };

    setSuccess('');
    setError(null);
    if (!emailInput.current?.validity.valid) return invalid('email', 'Enter a valid email address.');
    if (mode !== 'reset' && !password) return invalid('password', 'Enter your password.');
    if (mode === 'signup') {
      const passwordError = validatePassword(password);
      if (passwordError) return invalid('password', passwordError);
      if (password !== confirmPassword) return invalid('confirmPassword', 'Enter the same password in both fields.');
    }

    setPending('email');
    try {
      if (mode === 'reset') {
        const { error: resetError } = await resetPassword(email);
        if (resetError) {
          setError({ message: resetError.message || 'Failed to send reset email' });
        } else {
          setSuccess(demo ? 'Demo complete. No email was sent.' : 'Check your inbox for a password reset link.');
          setEmail('');
        }
      } else if (mode === 'signup') {
        const { error: signupError, needsConfirmation } = await signUpWithEmail(email, password, displayName);
        if (signupError) {
          setError({ message: signupError.message || 'Failed to create account' });
        } else if (needsConfirmation) {
          changeMode('signin');
          setSuccess(
            'Account created! Before signing in, check your inbox or spam folder for “Confirm your signup” from Supabase Auth <noreply@mail.app.supabase.io>.'
          );
          setDisplayName('');
        }
      } else {
        const { error: loginError } = await loginWithEmail(email, password);
        if (loginError) {
          const message = loginError.message || 'Invalid email or password';
          setError({ message: /email/i.test(message) && /confirm/i.test(message)
            ? 'Confirm your email before signing in. Check your inbox for the confirmation link.'
            : message });
        }
      }
    } catch {
      setError({ message: 'Something went wrong. Try again in a moment.' });
    } finally {
      setPending(null);
    }
  };

  const errorMessage = error && <p className="auth-message" role="alert" id="auth-error">{error.message}</p>;

  return (
    <div className="auth-page">
      <header>
        <p className="eyebrow">{demo ? 'Local demo' : 'My Switch Library'}</p>
        <h1>{demo && mode !== 'reset' ? 'Try My Switch Library' : headings[mode]}</h1>
        <p>{demo
          ? 'This demo uses browser storage only. Use test details, not a real password. No emails will be sent.'
          : mode === 'reset' ? 'Enter your email and we’ll send you a reset link.'
          : 'Keep your collection in sync across your devices.'}</p>
      </header>

      {mode !== 'reset' && (
        <>
          <Button
            fullWidth variant={demo ? 'primary' : 'secondary'} disabled={busy}
            loading={pending === 'provider'} onClick={handleProviderLogin}
            icon={demo ? <FontAwesomeIcon icon={faGamepad} /> : <GitHubIcon />}
          >
            {demo ? 'Start demo without an account' : 'Continue with GitHub'}
          </Button>
          <div className="auth-divider">{demo ? 'or use a test email' : 'or use email'}</div>
          <div className="auth-modes" role="group" aria-label="Email access">
            <button type="button" aria-label="Sign in with email" aria-pressed={mode === 'signin'}
              disabled={busy} onClick={() => changeMode('signin')}>Sign in</button>
            <button type="button" aria-label="Sign up with email" aria-pressed={mode === 'signup'}
              disabled={busy} onClick={() => changeMode('signup')}>Sign up</button>
          </div>
        </>
      )}

      <form onSubmit={handleEmailSubmit} noValidate aria-label={actions[mode]}>
        {!error?.field && errorMessage}
        {success && <p className="auth-message" role="status">{success}</p>}
        <div>
          <label htmlFor="email">Email *</label>
          <input
            type="email" id="email" ref={emailInput} autoComplete="email" required aria-required="true"
            value={email} placeholder="you@example.com" disabled={busy}
            onChange={event => { setEmail(event.target.value); setError(null); }}
            aria-invalid={error?.field === 'email'}
            aria-describedby={error?.field === 'email' ? 'auth-error' : undefined}
          />
          {error?.field === 'email' && errorMessage}
        </div>
        {error?.field === 'password' && errorMessage}
        {mode === 'signup' && (
          <div>
            <label htmlFor="displayName">Display name (optional)</label>
            <input
              type="text" id="displayName" autoComplete="nickname" maxLength={50}
              value={displayName} onChange={event => setDisplayName(event.target.value)}
              disabled={busy} aria-describedby="name-hint"
            />
            <small id="name-hint">Defaults to the part of your email before @.</small>
          </div>
        )}
        {mode !== 'reset' && (
          <div>
            <label htmlFor="password">Password *</label>
            <div className="auth-password">
              <input
                type={showPassword ? 'text' : 'password'} id="password" required aria-required="true"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                value={password} onChange={event => { setPassword(event.target.value); setError(null); }}
                disabled={busy} aria-invalid={error?.field === 'password'}
                aria-describedby={error?.field === 'password' ? 'auth-error'
                  : mode === 'signup' ? 'password-hint' : undefined}
              />
              <button
                type="button" className="auth-link" disabled={busy}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword(previous => !previous)}
              >{showPassword ? 'Hide' : 'Show'}</button>
            </div>
            {mode === 'signup' && (
              <small id="password-hint">Use 8 or more characters, including uppercase and lowercase letters, a number and a symbol.</small>
            )}
          </div>
        )}
        {mode === 'signup' && (
          <div>
            <label htmlFor="confirmPassword">Confirm password *</label>
            <input
              type={showPassword ? 'text' : 'password'} id="confirmPassword" required aria-required="true"
              autoComplete="new-password" value={confirmPassword} disabled={busy}
              onChange={event => { setConfirmPassword(event.target.value); setError(null); }}
              aria-invalid={error?.field === 'confirmPassword'}
              aria-describedby={error?.field === 'confirmPassword' ? 'auth-error' : undefined}
            />
            {error?.field === 'confirmPassword' && errorMessage}
          </div>
        )}
        {mode === 'signup' && !demo && <small>After signing up, check your inbox or spam folder for a confirmation email from Supabase Auth.</small>}
        <Button type="submit" fullWidth disabled={busy} loading={pending === 'email'} variant={demo && mode !== 'reset' ? 'secondary' : 'primary'}>
          {pending === 'email' ? 'Please wait…' : actions[mode]}
        </Button>
      </form>
      {mode !== 'signup' && (
        <button
          type="button" className="auth-link" disabled={busy}
          onClick={() => changeMode(mode === 'reset' ? 'signin' : 'reset')}
        >{mode === 'reset' ? 'Back to sign in' : 'Forgot password?'}</button>
      )}
    </div>
  );
}

function GitHubIcon() {
  return (
    <svg
      className="github-icon"
      viewBox="0 0 24 24"
      role="img"
      fill="currentColor"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.166 6.839 9.489.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.604-3.369-1.341-3.369-1.341-.454-1.155-1.11-1.462-1.11-1.462-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.831.092-.646.35-1.086.636-1.336-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.578 9.578 0 0112 6.836c.85.004 1.705.114 2.504.336 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.579.688.481C19.138 20.163 22 16.418 22 12c0-5.523-4.477-10-10-10z"
      />
    </svg>
  );
}
