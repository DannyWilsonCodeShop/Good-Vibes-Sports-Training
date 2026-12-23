/**
 * Spotify playback controls (Web API) with Authorization Code + PKCE: no client secret in the app.
 * App registered at developer.spotify.com (development mode: only users added under User Management).
 * Playback control needs Spotify Premium and an active Spotify device (e.g. the Spotify app playing).
 */
import { isNative } from '../native';

export const SPOTIFY_CLIENT_ID = '79013395e511468e859859f55f53aab9';
const SCOPES = 'user-read-playback-state user-modify-playback-state user-read-currently-playing';
const KEY = 'gv.spotify';
const VERIFIER = 'gv.spotify.verifier';

export function redirectUri(): string {
  return isNative() ? 'vybesports://spotify-callback' : `${window.location.origin}/spotify-callback`;
}

interface Tokens {
  access: string;
  refresh: string;
  expiresAt: number;
}

function load(): Tokens | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
}
function save(t: Tokens | null) {
  if (t) localStorage.setItem(KEY, JSON.stringify(t));
  else localStorage.removeItem(KEY);
  window.dispatchEvent(new Event('spotify-change'));
}

export const isConnected = () => !!load();

function b64url(bytes: Uint8Array): string {
  let s = '';
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return b64url(new Uint8Array(digest));
}

export function authUrl(challenge: string, state: string): string {
  const q = new URLSearchParams({
    client_id: SPOTIFY_CLIENT_ID,
    response_type: 'code',
    redirect_uri: redirectUri(),
    code_challenge_method: 'S256',
    code_challenge: challenge,
    scope: SCOPES,
    state,
  });
  return `https://accounts.spotify.com/authorize?${q}`;
}

/** Send the user to Spotify to approve. Comes back to /spotify-callback (web) or vybesports:// (iPhone). */
export async function connectSpotify(): Promise<void> {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const state = b64url(crypto.getRandomValues(new Uint8Array(12)));
  localStorage.setItem(VERIFIER, JSON.stringify({ verifier, state }));
  window.location.href = authUrl(await pkceChallenge(verifier), state);
}

async function tokenRequest(body: Record<string, string>): Promise<Tokens> {
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: SPOTIFY_CLIENT_ID, ...body }),
  });
  const j = await res.json();
  if (!res.ok) throw new Error(j.error_description ?? j.error ?? 'Spotify sign-in failed');
  const prev = load();
  return { access: j.access_token, refresh: j.refresh_token ?? prev?.refresh ?? '', expiresAt: Date.now() + j.expires_in * 1000 };
}

/** Finish sign-in from the redirect URL. Returns true if the URL was a Spotify callback. */
export async function handleSpotifyCallback(url: string): Promise<boolean> {
  if (!url.includes('spotify-callback')) return false;
  const u = new URL(url.replace('vybesports://', 'https://app/'));
  const code = u.searchParams.get('code');
  const pending = JSON.parse(localStorage.getItem(VERIFIER) ?? 'null') as { verifier: string; state: string } | null;
  localStorage.removeItem(VERIFIER);
  if (!code || !pending || u.searchParams.get('state') !== pending.state) return true;
  save(await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(), code_verifier: pending.verifier }));
  return true;
}

export function disconnectSpotify(): void {
  save(null);
}

async function token(): Promise<string | null> {
  const t = load();
  if (!t) return null;
  if (t.expiresAt - Date.now() > 60_000) return t.access;
  try {
    const next = await tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh });
    save(next);
    return next.access;
  } catch {
    save(null);
    return null;
  }
}

async function api(method: string, path: string): Promise<Response | null> {
  const t = await token();
  if (!t) return null;
  return fetch(`https://api.spotify.com/v1/me/player${path}`, { method, headers: { Authorization: `Bearer ${t}` } });
}

export interface NowPlaying {
  title: string;
  artist: string;
  art?: string;
  playing: boolean;
}

/** null = nothing playing / no active device. */
export async function nowPlaying(): Promise<NowPlaying | null> {
  const r = await api('GET', '');
  if (!r || r.status === 204 || !r.ok) return null;
  const j = await r.json();
  const item = j.item;
  if (!item) return null;
  return {
    title: item.name,
    artist: (item.artists ?? []).map((a: { name: string }) => a.name).join(', ') || item.show?.name || '',
    art: item.album?.images?.at(-1)?.url,
    playing: !!j.is_playing,
  };
}

export type ControlResult = { ok: true } | { ok: false; message: string; needsApp?: boolean };

export const OPEN_SPOTIFY_MESSAGE = 'Open Spotify on this phone, then tap Play again.';

/** Short user message for a non-2xx Spotify status. */
export function statusMessage(status: number): string {
  if (status === 401) return 'Spotify sign-in expired. Reconnect Spotify in Settings.';
  if (status === 403) return 'Playback control needs Spotify Premium.';
  if (status === 404) return 'Open Spotify and start a song first.';
  if (status === 429) return 'Spotify is busy. Try again in a moment.';
  return `Spotify error ${status}`;
}

const fail = (status: number): ControlResult => ({ ok: false, message: statusMessage(status) });
const NOT_CONNECTED: ControlResult = { ok: false, message: 'Connect Spotify in Settings.' };

async function control(method: string, path: string): Promise<ControlResult> {
  let r: Response | null;
  try {
    r = await api(method, path);
  } catch {
    return { ok: false, message: 'Could not reach Spotify. Check your connection.' };
  }
  if (!r) return NOT_CONNECTED;
  if (r.ok) return { ok: true };
  return fail(r.status);
}

interface Device {
  id: string | null;
  is_active?: boolean;
  type?: string;
}

/** Start playback. If no device is active, move playback to this phone (or the first device). */
export async function play(): Promise<ControlResult> {
  const first = await control('PUT', '/play');
  if (first.ok || first.message !== statusMessage(404)) return first;
  try {
    const dr = await api('GET', '/devices');
    if (!dr) return NOT_CONNECTED;
    if (!dr.ok) return fail(dr.status);
    const devices = (((await dr.json()) as { devices?: Device[] }).devices ?? []).filter((d) => d.id);
    if (devices.length === 0) return { ok: false, needsApp: true, message: OPEN_SPOTIFY_MESSAGE };
    const pick = devices.find((d) => d.is_active) ?? devices.find((d) => d.type === 'Smartphone') ?? devices[0];
    const t = await token();
    if (!t) return NOT_CONNECTED;
    const tr = await fetch('https://api.spotify.com/v1/me/player', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ device_ids: [pick.id], play: true }),
    });
    return tr.ok ? { ok: true } : fail(tr.status);
  } catch {
    return { ok: false, message: 'Could not reach Spotify. Check your connection.' };
  }
}
export const pause = () => control('PUT', '/pause');
export const nextTrack = () => control('POST', '/next');
export const previousTrack = () => control('POST', '/previous');
