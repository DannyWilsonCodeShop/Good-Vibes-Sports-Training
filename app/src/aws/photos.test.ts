import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./auth', () => ({ idToken: async () => 'tok' }));
vi.mock('./config', () => ({ config: () => ({ apiUrl: 'https://api.test' }) }));

import {
  clearPhotoUrlCache,
  deleteRemotePhoto,
  flushPhotoQueue,
  pendingPhotos,
  photoUrl,
  queuePhoto,
  removePending,
  uploadPhoto,
  URL_TTL_MS,
} from './photos';

const ID1 = '11111111-1111-4111-8111-111111111111';
const ID2 = '22222222-2222-4222-8222-222222222222';
const ok = (body: unknown = {}) => ({ ok: true, status: 200, json: async () => body });
const mockFetch = () => globalThis.fetch as unknown as ReturnType<typeof vi.fn>;

beforeEach(async () => {
  vi.stubGlobal('fetch', vi.fn());
  clearPhotoUrlCache();
  for (const p of await pendingPhotos()) await removePending(p.id);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function routeFetch(failPut = false) {
  mockFetch().mockImplementation(async (url: string, init: RequestInit) => {
    if (url.endsWith('/photos/upload-url')) {
      const { id } = JSON.parse(init.body as string);
      return ok({ url: `https://s3.test/${id}`, key: `photos/sub/${id}.jpg`, headers: { 'Content-Type': 'image/jpeg' } });
    }
    if (url.startsWith('https://s3.test/')) return failPut ? { ok: false, status: 500 } : ok();
    if (url.endsWith('/photos/download-url')) return ok({ url: 'https://s3.test/get' });
    if (url.endsWith('/photos')) return ok({ deleted: true });
    throw new Error('unexpected ' + url);
  });
}

describe('pending store', () => {
  it('queues, lists and removes photos', async () => {
    await queuePhoto(ID1, new Blob(['abc']));
    await queuePhoto(ID2, new Blob(['de']));
    const list = await pendingPhotos();
    expect(list.map((p) => p.id).sort()).toEqual([ID1, ID2]);
    await removePending(ID1);
    expect((await pendingPhotos()).map((p) => p.id)).toEqual([ID2]);
  });
});

describe('uploadPhoto', () => {
  it('requests an upload URL then PUTs the blob with the returned headers', async () => {
    routeFetch();
    const blob = new Blob(['abcd']);
    expect(await uploadPhoto(ID1, blob)).toBe(`photos/sub/${ID1}.jpg`);
    const [first, second] = mockFetch().mock.calls;
    expect(first[0]).toBe('https://api.test/photos/upload-url');
    expect(first[1].headers.authorization).toBe('Bearer tok');
    expect(JSON.parse(first[1].body)).toEqual({ id: ID1, bytes: 4 });
    expect(second[0]).toBe(`https://s3.test/${ID1}`);
    expect(second[1]).toMatchObject({ method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: blob });
  });
  it('throws when the PUT fails', async () => {
    routeFetch(true);
    await expect(uploadPhoto(ID1, new Blob(['a']))).rejects.toThrow();
  });
});

describe('flushPhotoQueue', () => {
  it('uploads pending photos and removes them', async () => {
    routeFetch();
    await queuePhoto(ID1, new Blob(['a']));
    await queuePhoto(ID2, new Blob(['b']));
    expect(await flushPhotoQueue()).toBe(2);
    expect(await pendingPhotos()).toEqual([]);
  });
  it('keeps photos queued when the upload fails', async () => {
    routeFetch(true);
    await queuePhoto(ID1, new Blob(['a']));
    expect(await flushPhotoQueue()).toBe(0);
    expect((await pendingPhotos()).length).toBe(1);
  });
});

describe('photoUrl', () => {
  it('caches the presigned link for 10 minutes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    routeFetch();
    const key = `photos/sub/${ID1}.jpg`;
    expect(await photoUrl(key)).toBe('https://s3.test/get');
    await photoUrl(key);
    expect(mockFetch()).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + URL_TTL_MS + 1);
    await photoUrl(key);
    expect(mockFetch()).toHaveBeenCalledTimes(2);
  });
  it('returns a local object URL while the photo is still pending', async () => {
    routeFetch();
    const spy = vi.fn(() => 'blob:local');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: spy }));
    await queuePhoto(ID1, new Blob(['a']));
    expect(await photoUrl(`photos/sub/${ID1}.jpg`)).toBe('blob:local');
    expect(mockFetch()).not.toHaveBeenCalled();
  });
});

describe('deleteRemotePhoto', () => {
  it('sends DELETE with the key', async () => {
    routeFetch();
    await deleteRemotePhoto(`photos/sub/${ID1}.jpg`);
    const [url, init] = mockFetch().mock.calls[0];
    expect(url).toBe('https://api.test/photos');
    expect(init.method).toBe('DELETE');
    expect(JSON.parse(init.body)).toEqual({ key: `photos/sub/${ID1}.jpg` });
  });
});
