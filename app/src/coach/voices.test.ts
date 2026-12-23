import { afterEach, describe, expect, it, vi } from 'vitest';
import { nativeVoiceIndex, webVoice } from './voices';

const fake = [{ name: 'Ava', lang: 'en-US', voiceURI: 'ava' }];

function stubSpeech(voices: typeof fake) {
  const synth = { getVoices: () => voices };
  vi.stubGlobal('window', { speechSynthesis: synth });
  vi.stubGlobal('speechSynthesis', synth);
}

afterEach(() => vi.unstubAllGlobals());

describe('voice fallback', () => {
  it('uses the default voice (-1 / undefined) when none is saved', async () => {
    stubSpeech(fake);
    expect(await nativeVoiceIndex(undefined)).toBe(-1);
    expect(webVoice(undefined)).toBeUndefined();
  });
  it('falls back to default for an unknown voiceURI without throwing', async () => {
    stubSpeech(fake);
    expect(await nativeVoiceIndex('gone')).toBe(-1);
    expect(webVoice('gone')).toBeUndefined();
  });
  it('finds a known voice', async () => {
    stubSpeech(fake);
    expect(await nativeVoiceIndex('ava')).toBe(0);
    expect(webVoice('ava')?.voiceURI).toBe('ava');
  });
});
