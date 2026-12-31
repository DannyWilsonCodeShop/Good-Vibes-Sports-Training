import { useState, type FormEvent } from 'react';
import { TRACKING_NOTICE } from '../legal';
import { AuthError, confirmForgotPassword, confirmSignUp, forgotPassword, resendCode, signIn, signUp, type User } from '../aws/auth';

type Mode = 'signin' | 'signup' | 'confirm' | 'forgot' | 'reset';

const MESSAGES: Record<string, string> = {
  NotAuthorizedException: 'Wrong email or password.',
  UserNotConfirmedException: 'Please confirm your email first.',
  UsernameExistsException: 'An account with that email already exists. Sign in instead.',
  CodeMismatchException: 'That code is not right. Check your email and try again.',
  ExpiredCodeException: 'That code expired. Send a new one.',
  InvalidPasswordException: 'Password must be at least 8 characters with upper case, lower case and a number.',
  LimitExceededException: 'Too many tries. Wait a few minutes and try again.',
};

export function AuthScreen({ onSignedIn }: { onSignedIn: (u: User) => void }) {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      if (e instanceof AuthError) {
        if (e.code === 'UserNotConfirmedException') {
          setMode('confirm');
          await resendCode(email).catch(() => {});
          setInfo('We sent a confirmation code to your email.');
        }
        setError(MESSAGES[e.code] ?? e.message);
      } else {
        setError(navigator.onLine ? String((e as Error).message) : 'You are offline. Connect to sign in.');
      }
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (mode === 'signin') run(async () => onSignedIn(await signIn(email, password)));
    if (mode === 'signup') {
      if (!firstName.trim()) {
        setError('Please enter your first name.');
        return;
      }
      run(async () => {
        await signUp(email, password, firstName.trim(), lastName.trim());
        setMode('confirm');
        setInfo('We sent a confirmation code to your email.');
      });
    }
    if (mode === 'confirm')
      run(async () => {
        await confirmSignUp(email, code);
        onSignedIn(await signIn(email, password));
      });
    if (mode === 'forgot')
      run(async () => {
        await forgotPassword(email);
        setMode('reset');
        setInfo('If that email has an account, a reset code is on its way.');
      });
    if (mode === 'reset')
      run(async () => {
        await confirmForgotPassword(email, code, password);
        onSignedIn(await signIn(email, password));
      });
  }

  const titles: Record<Mode, string> = {
    signin: 'Sign in',
    signup: 'Create your account',
    confirm: 'Confirm your email',
    forgot: 'Reset your password',
    reset: 'Choose a new password',
  };
  const buttons: Record<Mode, string> = {
    signin: 'Sign in',
    signup: 'Create account',
    confirm: 'Confirm and sign in',
    forgot: 'Send reset code',
    reset: 'Save password and sign in',
  };

  return (
    <main className="auth-shell">
      <img className="auth-track" src="/login-track.svg" alt="" aria-hidden="true" draggable="false" />
      <div className="auth-content">
        <img className="auth-wordmark" src="/logo.png" alt="Starting Line" />
        <section className="auth-card" aria-labelledby="auth-title">
          <div className="auth-head center">
            <h1 id="auth-title">{titles[mode]}</h1>
            <p className="muted">Strength, plyometrics, basketball and running. Your workouts sync to your account.</p>
          </div>

          <form className="auth-form" onSubmit={submit}>
            {mode === 'signup' && (
              <div className="auth-name-row">
                <label className="field">
                  First name
                  <input required maxLength={50} value={firstName} onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" />
                </label>
                <label className="field">
                  Last name
                  <input maxLength={50} value={lastName} onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" />
                </label>
              </div>
            )}
            <label className="field">
              Email
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                inputMode="email"
                disabled={mode === 'confirm' || mode === 'reset'}
              />
            </label>
            {(mode === 'confirm' || mode === 'reset') && (
              <label className="field">
                Code from your email
                <input required value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" />
              </label>
            )}
            {(mode === 'signin' || mode === 'signup' || mode === 'reset' || (mode === 'confirm' && !password)) && (
              <label className="field">
                {mode === 'reset' ? 'New password' : 'Password'}
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                />
              </label>
            )}
            {mode === 'signup' && <p className="tiny muted auth-notice">{TRACKING_NOTICE}</p>}
            {info && <p className="small accent-text auth-message" role="status">{info}</p>}
            {error && <p className="error auth-message" role="alert">{error}</p>}
            <button className="primary" disabled={busy} aria-busy={busy}>
              {busy ? 'One moment…' : buttons[mode]}
            </button>
          </form>

          <div className="auth-links center">
            {mode === 'signin' && (
              <>
                <button type="button" className="link" onClick={() => { setMode('signup'); setError(null); }}>
                  New here? Create an account
                </button>
                <button type="button" className="link muted" onClick={() => { setMode('forgot'); setError(null); }}>
                  Forgot password
                </button>
              </>
            )}
            {mode === 'confirm' && (
              <button type="button" className="link" onClick={() => run(async () => { await resendCode(email); setInfo('New code sent.'); })}>
                Send a new code
              </button>
            )}
            {mode !== 'signin' && (
              <button type="button" className="link muted" onClick={() => { setMode('signin'); setError(null); setInfo(null); }}>
                Back to sign in
              </button>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
