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
  firstName?: string;
  lastName?: string;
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

/** Split a full name on whitespace: first word, and the rest as last name. */
export function splitName(name?: string): { firstName?: string; lastName?: string } {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') || undefined };
}

/** Build a User from ID token claims; given_name/family_name win, `name` is the fallback. */
export function userFromClaims(c: Record<string, unknown>): User {
  const name = c.name ? String(c.name) : undefined;
  const split = splitName(name);
  const given = typeof c.given_name === 'string' ? c.given_name.trim() : '';
  const family = typeof c.family_name === 'string' ? c.family_name.trim() : '';
  return {
    sub: String(c.sub),
    email: String(c.email ?? ''),
    name,
    firstName: given || split.firstName,
    lastName: family || (given ? undefined : split.lastName),
  };
}

function userFrom(t: Tokens): User {
  return userFromClaims(decode(t.idToken));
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

function nameAttributes(firstName: string, lastName: string) {
  const f = firstName.trim();
  const l = lastName.trim();
  const full = [f, l].filter(Boolean).join(' ');
  return [
    ...(f ? [{ Name: 'given_name', Value: f }] : []),
    ...(l ? [{ Name: 'family_name', Value: l }] : []),
    ...(full ? [{ Name: 'name', Value: full }] : []),
  ];
}

export async function signUp(email: string, password: string, firstName: string, lastName: string): Promise<void> {
  await call('SignUp', {
    ClientId: config().userPoolClientId,
    Username: email.trim().toLowerCase(),
    Password: password,
    UserAttributes: [{ Name: 'email', Value: email.trim().toLowerCase() }, ...nameAttributes(firstName, lastName)],
  });
}

/** Save first and last name on the Cognito user, then refresh tokens so the app sees them. */
export async function updateProfile(firstName: string, lastName: string): Promise<User | null> {
  await idToken();
  const t = loadTokens();
  if (!t) throw new SessionExpired('Not signed in');
  await call('UpdateUserAttributes', { AccessToken: t.accessToken, UserAttributes: nameAttributes(firstName, lastName) });
  saveTokens({ ...t, expiresAt: 0 }); // force a refresh for a new ID token with the names
  await idToken();
  return currentUser();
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
