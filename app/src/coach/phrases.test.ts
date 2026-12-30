import { describe, expect, it } from 'vitest';
import { DEFAULT_PLANS } from '../data/exercises';
import { buildCalisthenicsSession } from '../engine/calisthenics';
import { buildHoops, buildJump, buildStrength } from '../engine/session';
import { FULL_BODY_STRETCH } from '../data/exercises';
import { FULL_FLOW, POSE_BY_KEY } from '../data/yoga';
import { finishPhrase, introPhrase, restPhrase, spokenDuration, startPhrase, stretchReadyPhrase, yogaPosePhrase } from './phrases';

describe('name before "Get ready"', () => {
  it('says each stretch name and its position before Get ready', () => {
    expect(stretchReadyPhrase('Overhead Arm Pull', 'Right side first')).toBe('Overhead Arm Pull, Right side first. Get ready.');
    for (const s of FULL_BODY_STRETCH) {
      const t = stretchReadyPhrase(s.name, `${s.positions[0]} first`);
      expect(t.startsWith(s.name)).toBe(true);
      expect(t.indexOf(s.name)).toBeLessThan(t.indexOf('Get ready'));
      expect(t.indexOf(s.positions[0])).toBeLessThan(t.indexOf('Get ready'));
    }
  });
  it('says each yoga pose name first, then the side, and never starts with Get ready', () => {
    for (const st of FULL_FLOW) {
      const name = POSE_BY_KEY[st.pose]?.name ?? st.pose;
      const t = yogaPosePhrase(name, st.sides === 2 ? 'Right' : null, st.cue);
      expect(t.startsWith(name)).toBe(true);
      expect(t).not.toMatch(/^Get ready/);
    }
    expect(yogaPosePhrase('Warrior', 'Left', 'Step back')).toBe('Warrior. Left side. Step back.');
  });
  it('timed holds say the name before anything else', () => {
    const s = buildStrength({ id: 'x', plan: DEFAULT_PLANS[0], goal: 'strength', unit: 'lb', history: [], now });
    const plank = { ...s, items: [{ key: 'plank', name: 'Plank', group: 'Core', tracking: 'timed' as const, targetSets: 2, sets: [], activeSec: 0 }] };
    expect(introPhrase(plank, 0, null)).toBe('Plank. Set 1 of 2. Tap start when ready.');
  });
});

const now = new Date('2027-01-20T10:00:00Z');

describe('phrases', () => {
  it('speaks durations naturally', () => {
    expect(spokenDuration(45)).toBe('45 seconds');
    expect(spokenDuration(60)).toBe('1 minute');
    expect(spokenDuration(90)).toBe('1 minute 30 seconds');
    expect(spokenDuration(120)).toBe('2 minutes');
  });

  it('announces a strength set with weight and target', () => {
    const s = buildStrength({ id: 'x', plan: DEFAULT_PLANS[0], goal: 'strength', unit: 'lb', history: [], now });
    const bench = s.items.findIndex((i) => i.key === 'bench-press');
    expect(introPhrase(s, bench, 120)).toBe('Bench Press. Set 1 of 3. 120 pounds. Aim for 6 to 8 reps.');
    expect(introPhrase(s, bench, null)).toContain('Baseline set. Enter a starting weight.');
    s.items[bench].sets = [{ weight: 1, reps: 1, at: '' }, { weight: 1, reps: 1, at: '' }];
    expect(introPhrase(s, bench, 125)).toBe('Bench Press. Last set. 125 pounds. Aim for 6 to 8 reps.');
  });

  it('announces plyometric reps, each leg', () => {
    const j = buildJump({ id: 'j', history: [], run: 1, now })!;
    expect(introPhrase(j, 0, null)).toBe('Leap Ups. Set 1 of 2. 20 reps.');
    expect(introPhrase(j, 1, null)).toBe('Calf Raises. Set 1 of 2. 10 reps each leg.');
  });

  it('announces basketball sections on their first drill', () => {
    const h = buildHoops({ id: 'h', now });
    expect(introPhrase(h, 0, null)).toMatch(/^Section 1, Warmup\. Backwards walk/);
    expect(introPhrase(h, 1, null)).not.toMatch(/Section/);
  });

  it('start, rest and finish lines', () => {
    const j = buildJump({ id: 'j', history: [], run: 1, now })!;
    expect(startPhrase(j, false)).toBe('Starting Plyometrics · Week 1. 4 exercises.');
    expect(restPhrase(120, true)).toBe('Rest. Up to 2 minutes.');
    expect(restPhrase(90, false)).toBe('Rest. 1 minute 30 seconds.');
    expect(finishPhrase(5, 5)).toContain('Weekly goal met');
  });
  it('introduces a movement drill with its name and distance only', () => {
    const c = buildCalisthenicsSession(['hsd', 'mmd1', 'mmd2'], 'r', now);
    const i = c.items.findIndex((x) => x.key === 'mmd1:verticals');
    expect(introPhrase(c, i, null)).toBe('Verticals. 25 yards out and 25 yards back.');
    expect(introPhrase(c, 0, null)).toMatch(/Slow|Moderate/);
  });
});
