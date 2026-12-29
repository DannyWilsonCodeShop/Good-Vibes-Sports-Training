import { describe, expect, it } from 'vitest';
import { CALI_DRILLS, caliExerciseForKey } from '../data/calisthenics';
import { buildCalisthenicsSession, defaultDrills, nextConditioning, orderDrills } from './calisthenics';
import { recordsCsv } from './export';
import type { Session } from './types';

const NOW = new Date(2027, 0, 20, 10);
const done = (drills: Parameters<typeof buildCalisthenicsSession>[0], day: number, finished = true): Session => ({
  ...buildCalisthenicsSession(drills, `c${day}`, new Date(2027, 0, day, 10)),
  finishedAt: finished ? new Date(2027, 0, day, 11).toISOString() : undefined,
});

describe('buildCalisthenicsSession', () => {
  it('orders selected drills canonically, exercise by exercise', () => {
    const s = buildCalisthenicsSession(['recovery', 'cd2', 'prep'], 'x', NOW);
    const expected = [0, 5, 7].flatMap((i) => CALI_DRILLS[i].exercises.map((e) => e.key));
    expect(s.items.map((i) => i.key)).toEqual(expected);
    expect(s.type).toBe('calisthenics');
  });

  it('makes bodyweight reps items and stretch check items', () => {
    const s = buildCalisthenicsSession(['prep', 'recovery'], 'x', NOW);
    expect(s.items.slice(0, 10).every((i) => i.tracking === 'bodyweight' && i.targetSets === 1 && i.sets.length === 0)).toBe(true);
    expect(s.items.slice(10).every((i) => i.tracking === 'check' && i.key.endsWith('~recovery'))).toBe(true);
    expect(s.items).toHaveLength(15);
  });

  it('orders the running drills canonically and builds their items', () => {
    const s = buildCalisthenicsSession(['cd1', 'mmd2', 'recovery', 'mmd1', 'hsd', 'prep'], 'x', NOW);
    expect(orderDrills(['cd1', 'mmd2', 'recovery', 'mmd1', 'hsd', 'prep'])).toEqual(['prep', 'hsd', 'mmd1', 'mmd2', 'cd1', 'recovery']);
    const groups = s.items.map((i) => i.group).filter((g, i, a) => a.indexOf(g) === i);
    expect(groups).toEqual(['Preparation Drill', 'Hip Stability Drill', 'Military Movement Drill 1', 'Military Movement Drill 2', 'Conditioning Drill 1', 'Recovery Drill']);
    const hsd = s.items.filter((i) => i.key.startsWith('hsd:'));
    expect(hsd).toHaveLength(5);
    expect(hsd.every((i) => i.tracking === 'bodyweight')).toBe(true);
    const mmd = s.items.filter((i) => i.key.startsWith('mmd'));
    expect(mmd).toHaveLength(6);
    expect(mmd.every((i) => i.tracking === 'check' && !!i.detail && i.detail === caliExerciseForKey(i.key)?.cue)).toBe(true);
  });
  it('titles the workout', () => {
    expect(buildCalisthenicsSession(['mmd2', 'hsd', 'mmd1'], 'x', NOW).title).toBe('Running drills');
    expect(buildCalisthenicsSession(['hsd', 'mmd1'], 'x', NOW).title).toBe('Calisthenics · Hip Stability + Movement Drill 1');
    expect(buildCalisthenicsSession(['prep', 'hsd', 'cd1', 'recovery'], 'x', NOW).title).toBe('Calisthenics + running drills');
    expect(buildCalisthenicsSession(['prep', 'cd1', 'recovery'], 'x', NOW).title).toBe('Calisthenics');
    expect(buildCalisthenicsSession(['prep', 'recovery'], 'x', NOW).title).toBe('Calisthenics · Preparation + Recovery');
    expect(buildCalisthenicsSession(['cd3', 'cd1'], 'x', NOW).title).toBe('Calisthenics · Conditioning 1 + Conditioning 3');
  });
});

describe('rotation', () => {
  it('starts at cd1 and cycles cd1 > cd2 > cd3 > cd1', () => {
    expect(nextConditioning([])).toBe('cd1');
    expect(nextConditioning([done(['prep', 'cd1', 'recovery'], 1)])).toBe('cd2');
    expect(nextConditioning([done(['cd2'], 2), done(['cd1'], 1)])).toBe('cd3');
    expect(nextConditioning([done(['cd3'], 3), done(['cd2'], 2)])).toBe('cd1');
  });

  it('ignores unfinished and non-calisthenics workouts, and workouts without a conditioning drill', () => {
    const strength: Session = { id: 's', type: 'strength', title: 'x', startedAt: new Date(2027, 0, 9).toISOString(), finishedAt: new Date(2027, 0, 9).toISOString(), items: [] };
    expect(nextConditioning([done(['cd2'], 2), done(['cd3'], 5, false), strength, done(['prep'], 8)])).toBe('cd3');
  });

  it('defaults to Preparation, next Conditioning, Recovery', () => {
    expect(defaultDrills([])).toEqual(['prep', 'cd1', 'recovery']);
    expect(defaultDrills([done(['cd3'], 1)])).toEqual(['prep', 'cd1', 'recovery']);
    expect(defaultDrills([done(['hsd', 'mmd1', 'mmd2'], 2)])).toEqual(['prep', 'cd1', 'recovery']);
  });
  it('ignores the running drills when picking the next conditioning drill', () => {
    expect(nextConditioning([done(['hsd', 'mmd1', 'mmd2'], 5), done(['cd2'], 2)])).toBe('cd3');
    expect(nextConditioning([done(['prep', 'hsd', 'cd1', 'mmd2'], 6)])).toBe('cd2');
  });
});

describe('calisthenics CSV', () => {
  it('writes one row per exercise with reps and training Calisthenics', () => {
    const s = done(['cd1'], 4);
    s.items.forEach((it, i) => it.sets.push({ weight: 0, reps: 5 + i, at: s.startedAt }));
    const rows = recordsCsv([s], []).trim().split('\r\n').slice(1);
    expect(rows).toHaveLength(5);
    expect(rows[0].split(',').slice(2, 3)).toEqual(['Calisthenics']);
    expect(rows[0]).toContain('Power Jump');
    expect(rows[4].split(',')[10]).toBe('9'); // value column
    expect(rows[0].split(',')[11]).toBe('reps');
  });
});
