/**
 * Amazon Cognito sign-in using the Cognito Identity Provider JSON API directly (no SDK).
 * These calls are public (no AWS credentials): SignUp, ConfirmSignUp, InitiateAuth, ForgotPassword...
 * Tokens are kept in localStorage so the app keeps working offline between sign-ins.
 */
import { config } from './config';

export interface User {
  sub: string;
  email: string;
  name?: string;
}

interface Tokens {
  idToken: string;
  accessToken: string;
  refreshToken: string;
  /** Epoch ms when the id token expires. */
  expiresAt: number;
}

const KEY = 'gv.auth';

export class AuthError extends Error {
  constructor(
    message: string,
    public code: string,
  ) {
    super(message);
  }
}

async function call<T>(target: string, body: Record<string, unknown>): Promise<T> {
  const { region } = config();
  const res = await fetch(`https://cognito-idp.${region}.amazonaws.com/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-amz-json-1.1',
      'X-Amz-Target': `AWSCognitoIdentityProviderService.${target}`,
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const code = String(json.__type ?? 'Error').split('#').pop()!;
    throw new AuthError(String(json.message ?? code), code);
  }
  return json as T;
}

function decode(token: string): Record<string, unknown> {
  let part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  while (part.length % 4) part += '=';
  const bytes = Uint8Array.from(atob(part), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

function loadTokens(): Tokens | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Tokens) : null;
  } catch {
    return null;
  }
}

function saveTokens(t: Tokens | null) {
  if (t) localStorage.setItem(KEY, JSON.stringify(t));
  else localStorage.removeItem(KEY);
}

function userFrom(t: Tokens): User {
  const c = decode(t.idToken);
  return { sub: String(c.sub), email: String(c.email ?? ''), name: c.name ? String(c.name) : undefined };
}

export function currentUser(): User | null {
  const t = loadTokens();
  return t ? userFrom(t) : null;
}

interface AuthResult {
  AuthenticationResult?: { IdToken: string; AccessToken: string; RefreshToken?: string; ExpiresIn: number };
  ChallengeName?: string;
}

export async function signIn(email: string, password: string): Promise<User> {
  const r = await call<AuthResult>('InitiateAuth', {
    AuthFlow: 'USER_PASSWORD_AUTH',
    ClientId: config().userPoolClientId,
    AuthParameters: { USERNAME: email.trim().toLowerCase(), PASSWORD: password },
  });
  const a = r.AuthenticationResult;
  if (!a || !a.RefreshToken) throw new AuthError(`Sign-in needs another step (${r.ChallengeName ?? 'unknown'})`, 'Challenge');
  const t: Tokens = {
    idToken: a.IdToken,
    accessToken: a.AccessToken,
    refreshToken: a.RefreshToken,
    expiresAt: Date.now() + a.ExpiresIn * 1000,
  };
  saveTokens(t);
  return userFrom(t);
}

export async function signUp(email: string, password: string, name: string): Promise<void> {
  await call('SignUp', {
    ClientId: config().userPoolClientId,
    Username: email.trim().toLowerCase(),
    Password: password,
    UserAttributes: [
      { Name: 'email', Value: email.trim().toLowerCase() },
      ...(name.trim() ? [{ Name: 'name', Value: name.trim() }] : []),
    ],
  });
}

export async function confirmSignUp(email: string, code: string): Promise<void> {
  await call('ConfirmSignUp', {
    ClientId: config().userPoolClientId,
    Username: email.trim().toLowerCase(),
    ConfirmationCode: code.trim(),
  });
}

export async function resendCode(email: string): Promise<void> {
  await call('ResendConfirmationCode', { ClientId: config().userPoolClientId, Username: email.trim().toLowerCase() });
}

export async function forgotPassword(email: string): Promise<void> {
  await call('ForgotPassword', { ClientId: config().userPoolClientId, Username: email.trim().toLowerCase() });
}

export async function confirmForgotPassword(email: string, code: string, password: string): Promise<void> {
  await call('ConfirmForgotPassword', {
    ClientId: config().userPoolClientId,
    Username: email.trim().toLowerCase(),
    ConfirmationCode: code.trim(),
    Password: password,
  });
}

/** Signals the refresh token is no longer valid and the user must sign in again. */
export class SessionExpired extends Error {}

/** A valid id token for the API, refreshing it when close to expiry. */
export async function idToken(): Promise<string> {
  const t = loadTokens();
  if (!t) throw new SessionExpired('Not signed in');
  if (t.expiresAt - Date.now() > 60_000) return t.idToken;
  try {
    const r = await call<AuthResult>('InitiateAuth', {
      AuthFlow: 'REFRESH_TOKEN_AUTH',
      ClientId: config().userPoolClientId,
      AuthParameters: { REFRESH_TOKEN: t.refreshToken },
    });
    const a = r.AuthenticationResult!;
    const next: Tokens = { ...t, idToken: a.IdToken, accessToken: a.AccessToken, expiresAt: Date.now() + a.ExpiresIn * 1000 };
    saveTokens(next);
    return next.idToken;
  } catch (e) {
    if (e instanceof AuthError && (e.code === 'NotAuthorizedException' || e.code === 'UserNotFoundException')) {
      throw new SessionExpired('Please sign in again');
    }
    throw e; // network trouble: keep the session, try later
  }
}

/** Permanently delete the signed-in Cognito user (call after their data is deleted). */
export async function deleteCurrentUser(): Promise<void> {
  await idToken(); // refreshes tokens if needed
  const t = loadTokens();
  if (!t) throw new SessionExpired('Not signed in');
  await call('DeleteUser', { AccessToken: t.accessToken });
  saveTokens(null);
}

export async function signOut(): Promise<void> {
  const t = loadTokens();
  saveTokens(null);
  if (t) {
    await call('RevokeToken', { ClientId: config().userPoolClientId, Token: t.refreshToken }).catch(() => {});
  }
}
