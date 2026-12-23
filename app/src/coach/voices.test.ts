import { afterEach, describe, expect, it, vi } from 'vitest';
import { allowedVoices, baseName, nativeVoiceIndex, resolveVoice, webVoice } from './voices';

const mk = (name: string, voiceURI = name, lang = 'en-US') => ({ name, lang, voiceURI });
describe('allow-list', () => {
  it('baseName strips quality and region suffixes', () => {
    expect(baseName('Samantha')).toBe('Samantha');
    expect(baseName('Samantha (Enhanced)')).toBe('Samantha');
    expect(baseName('Daniel (English (United Kingdom))')).toBe('Daniel');
    expect(baseName(' Karen - Premium ')).toBe('Karen');
  });
  it('allowedVoices keeps allowed English voices, best quality per name, in list order', () => {
    const list = [
      mk('Samantha', 'samantha'),
      mk('Samantha (Enhanced)', 'samantha.enh'),
      mk('Daniel', 'daniel', 'en-GB'),
      mk('Tessa', 'tessa', 'en-ZA'),
      mk('Ava', 'ava'),
      mk('Karen', 'karen.au', 'fr-FR'),
    ];
    expect(allowedVoices(list).map((v) => v.voiceURI)).toEqual(['tessa', 'daniel', 'samantha.enh']);
  });
  it('resolveVoice: saved, else Tessa, else first allowed, else undefined', () => {
    const list = [mk('Samantha', 's'), mk('Tessa', 't'), mk('Ava', 'a')];
    expect(resolveVoice('s', list)).toBe('s');
    expect(resolveVoice(undefined, list)).toBe('t');
    expect(resolveVoice('a', list)).toBe('t');
    expect(resolveVoice('gone', [mk('Samantha', 's')])).toBe('s');
    expect(resolveVoice('a', [mk('Ava', 'a')])).toBeUndefined();
  });
});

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
