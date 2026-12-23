import { describe, expect, it, vi } from 'vitest';
import { forSpeech } from './audio';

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
