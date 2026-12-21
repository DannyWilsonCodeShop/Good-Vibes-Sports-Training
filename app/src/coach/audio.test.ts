import { describe, expect, it } from 'vitest';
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
