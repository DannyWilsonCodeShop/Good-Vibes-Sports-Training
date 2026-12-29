import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getSignedUrl, send } = vi.hoisted(() => ({ getSignedUrl: vi.fn(), send: vi.fn() }));
vi.mock('@aws-sdk/s3-request-presigner', () => ({ getSignedUrl }));
vi.mock('@aws-sdk/client-s3', async (orig) => {
  const actual = await orig<typeof import('@aws-sdk/client-s3')>();
  return { ...actual, S3Client: class { send = send; } };
});

import { handler, isOwnKey, photoKey } from './photos';

const SUB = '11111111-2222-4333-8444-555555555555';
const OTHER = '99999999-2222-4333-8444-555555555555';
const ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const KEY = photoKey(SUB, ID);

function ev(routeKey: string, body?: unknown, sub: string | null = SUB, query?: Record<string, string>) {
  return {
    routeKey,
    body: body === undefined ? undefined : JSON.stringify(body),
    queryStringParameters: query,
    requestContext: { authorizer: { jwt: { claims: sub ? { sub } : {} } } },
  } as any;
}
const call = async (e: any) => {
  const r: any = await handler(e);
  return { status: r.statusCode as number, body: JSON.parse(r.body) };
};

beforeEach(() => {
  process.env.PHOTO_BUCKET = 'bkt';
  getSignedUrl.mockReset().mockResolvedValue('https://signed.example/x');
  send.mockReset().mockResolvedValue({});
});

describe('isOwnKey', () => {
  it('accepts the exact own key (any UUID case)', () => {
    expect(isOwnKey(SUB, KEY)).toBe(true);
    expect(isOwnKey(SUB, photoKey(SUB, ID.toUpperCase()))).toBe(true);
  });
  it.each([
    ['wrong prefix', `uploads/${SUB}/${ID}.jpg`],
    ['other sub', photoKey(OTHER, ID)],
    ['dot dot', `photos/${SUB}/../${OTHER}/${ID}.jpg`],
    ['encoded dot dot', `photos/${SUB}/%2e%2e/${ID}.jpg`],
    ['png', `photos/${SUB}/${ID}.png`],
    ['uppercase ext', `photos/${SUB}/${ID}.JPG`],
    ['double slash', `photos//${SUB}/${ID}.jpg`],
    ['missing id', `photos/${SUB}/.jpg`],
    ['non-uuid id', `photos/${SUB}/not-a-uuid.jpg`],
    ['trailing slash', `${KEY}/`],
    ['query string', `${KEY}?x=1`],
    ['encoded chars', `photos/${SUB}/${ID}%2ejpg`],
  ])('rejects %s', (_n, key) => expect(isOwnKey(SUB, key)).toBe(false));
  it('rejects empty or invalid sub', () => {
    expect(isOwnKey('', 'photos//' + ID + '.jpg')).toBe(false);
    expect(isOwnKey('a/b', `photos/a/b/${ID}.jpg`)).toBe(false);
  });
});

describe('handler', () => {
  it('upload-url returns presigned PUT with 300s expiry and ContentLength', async () => {
    const r = await call(ev('POST /photos/upload-url', { id: ID, bytes: 12345 }));
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ url: 'https://signed.example/x', key: KEY, headers: { 'Content-Type': 'image/jpeg' } });
    const [, cmd, opts] = getSignedUrl.mock.calls[0];
    expect(opts).toEqual({ expiresIn: 300 });
    expect(cmd.input).toMatchObject({ Bucket: 'bkt', Key: KEY, ContentType: 'image/jpeg', ContentLength: 12345 });
  });
  it('upload-url 400 on bad id or bytes', async () => {
    expect((await call(ev('POST /photos/upload-url', { id: 'nope', bytes: 10 }))).status).toBe(400);
    expect((await call(ev('POST /photos/upload-url', { id: ID, bytes: 0 }))).status).toBe(400);
    expect((await call(ev('POST /photos/upload-url', { id: ID, bytes: 1.5 }))).status).toBe(400);
  });
  it('upload-url 413 when oversize, 200 at the limit', async () => {
    expect((await call(ev('POST /photos/upload-url', { id: ID, bytes: 2_000_001 }))).status).toBe(413);
    expect((await call(ev('POST /photos/upload-url', { id: ID, bytes: 2_000_000 }))).status).toBe(200);
  });
  it('download-url 200 for own key with 900s expiry, 403 for other', async () => {
    const ok = await call(ev('POST /photos/download-url', { key: KEY }));
    expect(ok).toEqual({ status: 200, body: { url: 'https://signed.example/x' } });
    expect(getSignedUrl.mock.calls[0][2]).toEqual({ expiresIn: 900 });
    expect((await call(ev('POST /photos/download-url', { key: photoKey(OTHER, ID) }))).status).toBe(403);
    expect(getSignedUrl).toHaveBeenCalledTimes(1);
  });
  it('delete 200 for own key (body or query), 403 for other', async () => {
    expect(await call(ev('DELETE /photos', { key: KEY }))).toEqual({ status: 200, body: { deleted: true } });
    expect((await call(ev('DELETE /photos', undefined, SUB, { key: KEY }))).status).toBe(200);
    expect(send).toHaveBeenCalledTimes(2);
    expect((await call(ev('DELETE /photos', { key: photoKey(OTHER, ID) }))).status).toBe(403);
    expect(send).toHaveBeenCalledTimes(2);
  });
  it('401 without sub', async () => {
    expect((await call(ev('POST /photos/upload-url', { id: ID, bytes: 10 }, null))).status).toBe(401);
  });
});
