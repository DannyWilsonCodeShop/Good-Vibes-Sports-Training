import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.resetModules();
  vi.restoreAllMocks();
});

describe('recorded-audio duck bridge', () => {
  it('ducks and unducks one matching native interval', async () => {
    const duck = vi.fn(async () => {});
    const unduck = vi.fn(async () => {});
    vi.doMock('@capacitor/core', () => ({ registerPlugin: () => ({ duck, unduck }) }));
    vi.doMock('../native', () => ({ isNative: () => true }));
    const audio = await import('./audio');

    const token = await audio.duckAudio();
    expect(token).toBe(1);
    expect(duck).toHaveBeenCalledTimes(1);
    audio.unduckAudio(token);
    expect(unduck).toHaveBeenCalledTimes(1);
  });

  it('ignores stale and web unduck tokens', async () => {
    const duck = vi.fn(async () => {});
    const unduck = vi.fn(async () => {});
    vi.doMock('@capacitor/core', () => ({ registerPlugin: () => ({ duck, unduck }) }));
    vi.doMock('../native', () => ({ isNative: () => true }));
    const audio = await import('./audio');

    const old = await audio.duckAudio();
    const current = await audio.duckAudio();
    audio.unduckAudio(old);
    audio.unduckAudio(null);
    expect(unduck).not.toHaveBeenCalled();
    audio.unduckAudio(current);
    expect(unduck).toHaveBeenCalledTimes(1);
  });
});
