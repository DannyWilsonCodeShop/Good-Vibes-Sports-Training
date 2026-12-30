import { describe, expect, it, vi } from 'vitest';
import { forSpeech } from './audio';

describe('one voice, one line at a time (native)', () => {
  async function load(resolveDelayMs: number) {
    vi.resetModules();
    vi.useFakeTimers();
    const spoken: { text: string; voice: number; queueStrategy: number }[] = [];
    vi.doMock('@capacitor/core', () => ({ registerPlugin: () => ({ duck: async () => {}, unduck: async () => {} }) }));
    vi.doMock('../native', () => ({ isNative: () => true }));
    // The voice list is slow to load the first time: the saved voice (undefined) falls back to the default coach voice, index 7.
    vi.doMock('./voices', () => ({
      webVoice: () => undefined,
      resolveSavedVoice: async (u?: string) => {
        await new Promise((r) => setTimeout(r, resolveDelayMs));
        return u ?? 'tessa';
      },
      nativeVoiceIndex: async (u?: string) => (u === 'tessa' ? 7 : u === 'daniel' ? 2 : -1),
    }));
    vi.doMock('@capacitor-community/text-to-speech', () => ({
      QueueStrategy: { Flush: 0 },
      TextToSpeech: { speak: async (o: { text: string; voice: number; queueStrategy: number }) => void spoken.push(o), stop: async () => {} },
    }));
    return { spoken, audio: await import('./audio') };
  }

  it('every line uses the same voice and flushes, including lines said before the voice list has loaded', async () => {
    const { spoken, audio } = await load(500);
    const a = audio.speak('first');
    await vi.advanceTimersByTimeAsync(600);
    await a;
    const b = audio.speak('second');
    await vi.advanceTimersByTimeAsync(600);
    await b;
    audio.setVoice('daniel');
    const c = audio.speak('third');
    await vi.advanceTimersByTimeAsync(600);
    await c;
    expect(spoken.map((s) => s.voice)).toEqual([7, 7, 2]);
    expect(spoken.every((s) => s.queueStrategy === 0)).toBe(true);
    vi.useRealTimers();
  });

  it('a line still waiting for the voice is dropped when a newer line or stopSpeaking arrives', async () => {
    const { spoken, audio } = await load(500);
    const old = audio.speak('old');
    const newer = audio.speak('newer');
    const cut = audio.speak('cut');
    audio.stopSpeaking();
    await vi.advanceTimersByTimeAsync(600);
    await Promise.all([old, newer, cut]);
    expect(spoken).toEqual([]);
    const last = audio.speak('last');
    await vi.advanceTimersByTimeAsync(600);
    await last;
    expect(spoken.map((s) => s.text)).toEqual(['last']);
    vi.useRealTimers();
  });
});

describe('forSpeech', () => {
  it('reads names naturally', () => {
    expect(forSpeech('Starting Plyometrics · Week 1.')).toBe('Starting Plyometrics, Week 1.');
    expect(forSpeech('L/R quad')).toBe('left and right quad');
    expect(forSpeech('Incline DB Bench Press')).toBe('Incline dumbbell Bench Press');
    expect(forSpeech('17s. Set 1 of 3.')).toBe('seventeens. Set 1 of 3.');
    expect(forSpeech('King of the Hill 1v1, or 3v3')).toBe('King of the Hill 1 on 1, or 3 on 3');
    expect(forSpeech('Down R, back L 5x')).toBe('Down right, back left 5x');
    expect(forSpeech('Box Out & Rebound')).toBe('Box Out and Rebound');
    expect(forSpeech('Run 1 mile if you run it under 7:00, otherwise 2 miles')).toBe('Run 1 mile if you run it under 7 minutes, otherwise 2 miles');
  });
});

describe('speak ducking (native)', () => {
  it('ducks before each line and unducks once, 400 ms after the last line', async () => {
    vi.resetModules();
    vi.useFakeTimers();
    const calls: string[] = [];
    vi.doMock('@capacitor/core', () => ({
      registerPlugin: () => ({
        duck: async () => void calls.push('duck'),
        unduck: async () => void calls.push('unduck'),
      }),
    }));
    vi.doMock('../native', () => ({ isNative: () => true }));
    vi.doMock('./voices', () => ({ nativeVoiceIndex: async () => -1, webVoice: () => undefined, resolveSavedVoice: async (u?: string) => u }));
    vi.doMock('@capacitor-community/text-to-speech', () => ({
      QueueStrategy: { Flush: 0 },
      TextToSpeech: { speak: async ({ text }: { text: string }) => void calls.push('say ' + text), stop: async () => {} },
    }));
    const { speak } = await import('./audio');
    await speak('one');
    await speak('two');
    expect(calls).toEqual(['duck', 'say one', 'duck', 'say two']);
    await vi.advanceTimersByTimeAsync(399);
    expect(calls).not.toContain('unduck');
    await vi.advanceTimersByTimeAsync(2);
    expect(calls).toEqual(['duck', 'say one', 'duck', 'say two', 'unduck']);
    vi.useRealTimers();
    vi.doUnmock('@capacitor/core');
  });
});
