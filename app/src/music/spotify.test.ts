import { describe, expect, it } from 'vitest';
import { SPOTIFY_CLIENT_ID, authUrl, pkceChallenge } from './spotify';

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
