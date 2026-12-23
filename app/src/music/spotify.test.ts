import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OPEN_SPOTIFY_MESSAGE, SPOTIFY_CLIENT_ID, authUrl, pkceChallenge, play, statusMessage } from './spotify';

const resp = (status: number, body?: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body ?? {} }) as Response;

function setup(withToken: boolean) {
  const store = new Map<string, string>();
  if (withToken) store.set('gv.spotify', JSON.stringify({ access: 'tok', refresh: 'r', expiresAt: Date.now() + 3_600_000 }));
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  vi.stubGlobal('window', { dispatchEvent: () => true, location: { origin: 'https://example.test' } });
}

describe('play()', () => {
  beforeEach(() => setup(true));
  afterEach(() => vi.unstubAllGlobals());

  const mockFetch = (...responses: (Response | Error)[]) => {
    const f = vi.fn(async () => {
      const r = responses.shift();
      if (!r) throw new Error('unexpected fetch');
      if (r instanceof Error) throw r;
      return r;
    });
    vi.stubGlobal('fetch', f);
    return f;
  };
  const urlOf = (f: ReturnType<typeof vi.fn>, i: number) => (f.mock.calls[i] as unknown as [string, RequestInit])[0];
  const initOf = (f: ReturnType<typeof vi.fn>, i: number) => (f.mock.calls[i] as unknown as [string, RequestInit])[1];

  it('returns ok after one PUT /play on 204', async () => {
    const f = mockFetch(resp(204));
    expect(await play()).toEqual({ ok: true });
    expect(f).toHaveBeenCalledTimes(1);
    expect(urlOf(f, 0)).toBe('https://api.spotify.com/v1/me/player/play');
    expect(initOf(f, 0).method).toBe('PUT');
  });

  it('on 404 transfers playback to the smartphone when no device is active', async () => {
    const f = mockFetch(
      resp(404),
      resp(200, { devices: [{ id: 'c1', type: 'Computer', is_active: false }, { id: 's1', type: 'Smartphone', is_active: false }] }),
      resp(204),
    );
    expect(await play()).toEqual({ ok: true });
    expect(f).toHaveBeenCalledTimes(3);
    expect(urlOf(f, 1)).toBe('https://api.spotify.com/v1/me/player/devices');
    expect(urlOf(f, 2)).toBe('https://api.spotify.com/v1/me/player');
    expect(initOf(f, 2).method).toBe('PUT');
    expect(JSON.parse(initOf(f, 2).body as string)).toEqual({ device_ids: ['s1'], play: true });
  });

  it('on 404 prefers an active device', async () => {
    const f = mockFetch(
      resp(404),
      resp(200, { devices: [{ id: 's1', type: 'Smartphone', is_active: false }, { id: 'c1', type: 'Computer', is_active: true }] }),
      resp(204),
    );
    expect(await play()).toEqual({ ok: true });
    expect(JSON.parse(initOf(f, 2).body as string)).toEqual({ device_ids: ['c1'], play: true });
  });

  it('on 404 with no devices asks the user to open Spotify', async () => {
    mockFetch(resp(404), resp(200, { devices: [] }));
    expect(await play()).toEqual({ ok: false, needsApp: true, message: OPEN_SPOTIFY_MESSAGE });
  });

  it.each([401, 403, 429, 500])('maps status %i to its message', async (status) => {
    const f = mockFetch(resp(status));
    const r = await play();
    expect(r).toEqual({ ok: false, message: statusMessage(status) });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('maps the specific messages', () => {
    expect(statusMessage(401)).toMatch(/expired/i);
    expect(statusMessage(403)).toMatch(/Premium/);
    expect(statusMessage(429)).toMatch(/busy/i);
    expect(statusMessage(500)).toBe('Spotify error 500');
  });

  it('reports a network error', async () => {
    mockFetch(new TypeError('Failed to fetch'));
    expect(await play()).toEqual({ ok: false, message: 'Could not reach Spotify. Check your connection.' });
  });

  it('asks to connect when there is no token, without calling fetch', async () => {
    setup(false);
    const f = mockFetch();
    expect(await play()).toEqual({ ok: false, message: 'Connect Spotify in Settings.' });
    expect(f).not.toHaveBeenCalled();
  });
});

describe('spotify PKCE', () => {
  it('matches the RFC 7636 example challenge', async () => {
    expect(await pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });
  it('builds an authorize URL without a secret', () => {
    (globalThis as { window?: unknown }).window ??= { location: { origin: 'https://dezxq17lmelb4.cloudfront.net' } };
    const u = new URL(authUrl('abc', 'xyz'));
    expect(u.origin).toBe('https://accounts.spotify.com');
    expect(u.searchParams.get('client_id')).toBe(SPOTIFY_CLIENT_ID);
    expect(u.searchParams.get('code_challenge_method')).toBe('S256');
    expect(u.searchParams.get('redirect_uri')).toMatch(/spotify-callback$/);
    expect(u.toString()).not.toMatch(/secret/i);
  });
});
