import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { scoreTest } from '../testScore';
import { newRun } from '../run';
import { dueTest, testReminders } from './due';
import {
  advance,
  buildRecord,
  callsFor,
  EVENT_SEC,
  GET_READY_SEC,
  gpsRunSeconds,
  newTestState,
  phaseRemaining,
  reduce,
  REST_SEC,
  restRemaining,
  scoringFor,
  type TestAction,
  type TestState,
  validRepCount,
  runEntrySeconds,
} from './fitnessTest';
import type { FitnessTestRecord, PlannedWorkout, Program, ProgramWeek } from './types';

const T0 = 1_700_000_000_000;
const SC = { ageGroup: '22-26', sex: 'male' } as const;

function run(actions: [TestAction, number][], s = newTestState('t', 'practice', T0)): TestState {
  return actions.reduce((st, [a, t]) => reduce(st, a, t), s);
}

describe('event phases follow the wall clock', () => {
  const started = run([
    [{ type: 'begin' }, T0],
    [{ type: 'startEvent' }, T0],
  ]);
  it('get-ready lasts 10 s, then 2:00, then confirm', () => {
    expect(started.phase).toBe('getready');
    expect(phaseRemaining(started, T0 + 2500)).toBe(8); // rounds up
    expect(advance(started, T0 + 9999).phase).toBe('getready');
    const a = advance(started, T0 + GET_READY_SEC * 1000);
    expect(a.phase).toBe('active');
    expect(phaseRemaining(a, T0 + 10_000)).toBe(EVENT_SEC);
    expect(advance(started, T0 + (GET_READY_SEC + EVENT_SEC) * 1000 - 1).phase).toBe('active');
    expect(advance(started, T0 + (GET_READY_SEC + EVENT_SEC) * 1000).phase).toBe('confirm');
  });
  it('a late app wake-up (reload) lands in the right phase', () => {
    expect(advance(started, T0 + 60_000).phase).toBe('active');
    expect(phaseRemaining(advance(started, T0 + 70_000), T0 + 70_000)).toBe(60);
    expect(advance(started, T0 + 500_000).phase).toBe('confirm');
  });
  it('taps count only in the active phase, undo never goes below 0', () => {
    let s = reduce(started, { type: 'tap' }, T0 + 5000);
    expect(s.taps).toBe(0);
    s = reduce(s, { type: 'tap' }, T0 + 11_000);
    s = reduce(s, { type: 'tap' }, T0 + 12_000);
    s = reduce(s, { type: 'undo' }, T0 + 13_000);
    expect(s.taps).toBe(1);
    s = reduce(s, { type: 'undo' }, T0 + 13_500);
    s = reduce(s, { type: 'undo' }, T0 + 14_000);
    expect(s.taps).toBe(0);
    s = reduce(s, { type: 'tap' }, T0 + 11_000);
    // A tap after time is up is ignored and moves to confirm.
    const late = reduce(s, { type: 'tap' }, T0 + 200_000);
    expect(late.phase).toBe('confirm');
    expect(late.taps).toBe(1);
  });
});

describe('manual 2-mile time entry', () => {
  it('combines minutes and seconds and rejects blank, zero and out-of-range values', () => {
    expect(runEntrySeconds('16', '15')).toBe(975);
    expect(runEntrySeconds('0', '45')).toBe(45);
    expect(runEntrySeconds('99', '59')).toBe(5999);
    expect(runEntrySeconds('0', '0')).toBeNull();
    expect(runEntrySeconds('15', '60')).toBeNull();
    expect(runEntrySeconds('', '30')).toBeNull();
    expect(runEntrySeconds('16', '')).toBeNull();
    expect(runEntrySeconds('1a', '10')).toBeNull();
    expect(runEntrySeconds('-1', '10')).toBeNull();
    expect(runEntrySeconds('1.5', '10')).toBeNull();
    expect(runEntrySeconds('100', '10')).toBeNull();
  });
});
describe('end-of-event rep entry', () => {
  it('accepts only whole integers from 0 through 300 and keeps blank invalid', () => {
    expect(validRepCount('')).toBe(false);
    expect(validRepCount('   ')).toBe(false);
    expect(validRepCount('0')).toBe(true);
    expect(validRepCount('300')).toBe(true);
    expect(validRepCount('-1')).toBe(false);
    expect(validRepCount('301')).toBe(false);
    expect(validRepCount('1.5')).toBe(false);
  });
});

describe('flow through the test', () => {
  it('push-ups → rest → sit-ups → rest → run → results', () => {
    let s = run([
      [{ type: 'begin' }, T0],
      [{ type: 'startEvent' }, T0],
      [{ type: 'tick' }, T0 + 200_000],
      [{ type: 'confirm', count: 40 }, T0 + 201_000],
    ]);
    expect(s.step).toBe('rest1');
    expect(s.pushups).toBe(40);
    expect(restRemaining(s, T0 + 201_000)).toBe(REST_SEC);
    expect(restRemaining(s, T0 + 201_000 + 700_000)).toBe(0);
    s = run([[{ type: 'endRest' }, T0 + 300_000], [{ type: 'startEvent' }, T0 + 301_000], [{ type: 'tick' }, T0 + 500_000], [{ type: 'confirm', count: 50 }, T0 + 501_000]], s);
    expect(s.step).toBe('rest2');
    expect(s.situps).toBe(50);
    s = run([[{ type: 'endRest' }, T0 + 600_000], [{ type: 'chooseRun', mode: 'manual' }, T0 + 601_000], [{ type: 'setRun', seconds: 870, source: 'manual' }, T0 + 602_000]], s);
    expect(s.step).toBe('results');
    expect(s.runSeconds).toBe(870);
  });
  it('confirm only works on the confirm screen and clamps the count', () => {
    const s = run([[{ type: 'begin' }, T0], [{ type: 'confirm', count: 99 }, T0]]);
    expect(s.step).toBe('pushups');
    expect(s.pushups).toBeNull();
    const c = run([[{ type: 'startEvent' }, T0], [{ type: 'tick' }, T0 + 200_000], [{ type: 'confirm', count: 5000 }, T0 + 200_001]], s);
    expect(c.pushups).toBe(300);
  });
  it('state survives a JSON round trip (reload)', () => {
    const s = run([[{ type: 'begin' }, T0], [{ type: 'startEvent' }, T0], [{ type: 'tick' }, T0 + 20_000], [{ type: 'tap' }, T0 + 21_000]]);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });
});

describe('spoken calls', () => {
  it('calls one minute, thirty seconds and counts the last ten', () => {
    expect(callsFor('active', 61, 60)).toEqual([{ say: 'One minute remaining' }]);
    expect(callsFor('active', 31, 30)).toEqual([{ say: 'Thirty seconds remaining' }]);
    expect(callsFor('active', 11, 10)).toEqual([{ say: '10', beep: undefined }]);
    expect(callsFor('active', 4, 3)).toEqual([{ say: '3', beep: 'tick' }]);
    expect(callsFor('active', 50, 49)).toEqual([]);
    expect(callsFor('active', 10, 10)).toEqual([]);
  });
  it('get-ready ticks for the last three seconds', () => {
    expect(callsFor('getready', 5, 2).map((c) => c.say)).toEqual(['4', '3', '2'].filter((x) => Number(x) <= 3));
  });
});

describe('GPS run time', () => {
  it('is the sum of the first two mile splits', () => {
    const r = { ...newRun('mi'), splits: [450, 440] };
    expect(gpsRunSeconds(r)).toBe(890);
    expect(gpsRunSeconds({ ...r, splits: [450] })).toBeNull();
    expect(gpsRunSeconds(undefined)).toBeNull();
  });
});

describe('scoring choice and record', () => {
  const pre = { id: 'a', date: '2025-01-06', kind: 'pre', raw: { pushups: 1, situps: 1, runSeconds: 1 }, scoring: { ageGroup: '17-21', sex: 'female' }, points: null, programId: 'p1' } as FitnessTestRecord;
  it('post and mid use the program pre-test scoring, practice uses the profile', () => {
    expect(scoringFor('post', SC, [pre], 'p1')).toEqual(pre.scoring);
    expect(scoringFor('mid', SC, [pre], 'p1')).toEqual(pre.scoring);
    expect(scoringFor('post', SC, [pre], 'other')).toEqual(SC);
    expect(scoringFor('post', SC, [], 'p1')).toEqual(SC);
    expect(scoringFor('pre', SC, [pre], 'p1')).toEqual(SC);
    expect(scoringFor('practice', SC, [pre], 'p1')).toEqual(SC);
    expect(scoringFor('practice', undefined, [], undefined)).toBeNull();
  });
  it('builds a record with points, or raw only without scoring', () => {
    const s = run(
      [[{ type: 'begin' }, T0], [{ type: 'startEvent' }, T0], [{ type: 'tick' }, T0 + 200_000], [{ type: 'confirm', count: 40 }, T0 + 200_001], [{ type: 'endRest' }, T0 + 200_002], [{ type: 'startEvent' }, T0 + 200_003], [{ type: 'tick' }, T0 + 400_000], [{ type: 'confirm', count: 50 }, T0 + 400_001], [{ type: 'endRest' }, T0 + 400_002], [{ type: 'setRun', seconds: 870, source: 'manual' }, T0 + 400_003]],
      newTestState('r1', 'post', T0, 'p1'),
    );
    const rec = buildRecord(s, SC, '2025-03-01');
    expect(rec.kind).toBe('post');
    expect(rec.programId).toBe('p1');
    expect(rec.raw).toEqual({ pushups: 40, situps: 50, runSeconds: 870, runSource: 'manual' });
    expect(rec.points).toEqual(expect.objectContaining({ total: scoreTest(rec.raw, SC)!.total }));
    const raw = buildRecord(s, null, '2025-03-01');
    expect(raw.scoring).toBeNull();
    expect(raw.points).toBeNull();
    expect(buildRecord({ ...s, kind: 'practice' }, SC, '2025-03-01').programId).toBeUndefined();
  });
});

describe('property: phase math', () => {
  it('advance never moves backward and remaining stays within the phase length', () => {
    const base = run([[{ type: 'begin' }, T0], [{ type: 'startEvent' }, T0]]);
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 400_000 }), (dt) => {
        const s = advance(base, T0 + dt);
        const rem = phaseRemaining(s, T0 + dt);
        if (s.phase === 'getready') expect(rem).toBeLessThanOrEqual(GET_READY_SEC);
        if (s.phase === 'active') expect(rem).toBeLessThanOrEqual(EVENT_SEC);
        if (s.phase === 'confirm') expect(rem).toBeNull();
        expect(advance(s, T0 + dt)).toBe(s);
      }),
    );
  });
});

// ---- due tests and reminders
function item(id: string, day: number, variant: PlannedWorkout['variant'], done?: string): PlannedWorkout {
  return { id, day: day as PlannedWorkout['day'], kind: 'test', intensity: 'moderate', minutes: 30, variant, done };
}
function week(n: number, weekStart: string, items: PlannedWorkout[]): ProgramWeek {
  return { programId: 'p1', n, weekStart, phase: 'test', focus: '', items, notes: [] };
}
const program: Program = { id: 'p1', weeks: 12, startDate: '2025-01-06', firstWeekStart: '2025-01-06', status: 'active', testChoice: 'week1', createdAt: '2025-01-01' };

describe('dueTest', () => {
  const weeks = [week(1, '2025-01-06', [item('a', 2, 'pre')]), week(7, '2025-02-17', [item('b', 4, 'mid')])];
  it('is due on the day and stays due after it', () => {
    expect(dueTest(program, weeks, '2025-01-07')).toBeNull();
    const d = dueTest(program, weeks, '2025-01-08');
    expect(d?.kind).toBe('pre');
    expect(d?.late).toBe(false);
    const late = dueTest(program, weeks, '2025-01-10');
    expect(late?.late).toBe(true);
  });
  it('skips done tests, paused programs and returns the next kind', () => {
    const done = [week(1, '2025-01-06', [item('a', 2, 'pre', 'x')]), weeks[1]];
    expect(dueTest(program, done, '2025-01-20')).toBeNull();
    expect(dueTest(program, done, '2025-02-21')?.kind).toBe('mid');
    expect(dueTest({ ...program, status: 'paused' }, weeks, '2025-01-10')).toBeNull();
    expect(dueTest(undefined, weeks, '2025-01-10')).toBeNull();
  });
});

describe('testReminders', () => {
  const weeks = [week(1, '2025-01-06', [item('a', 2, 'pre')])]; // Wed 2025-01-08
  it('is 8:00 the day before and the day of', () => {
    const r = testReminders(program, weeks, new Date(2025, 0, 1, 12, 0));
    expect(r.map((x) => [x.date, x.hour, x.when])).toEqual([
      ['2025-01-07', 8, 'eve'],
      ['2025-01-08', 8, 'day'],
    ]);
  });
  it('drops reminders that are already past', () => {
    expect(testReminders(program, weeks, new Date(2025, 0, 7, 9, 0)).map((x) => x.when)).toEqual(['day']);
    expect(testReminders(program, weeks, new Date(2025, 0, 8, 9, 0))).toEqual([]);
    expect(testReminders({ ...program, status: 'paused' }, weeks, new Date(2025, 0, 1))).toEqual([]);
  });
});
