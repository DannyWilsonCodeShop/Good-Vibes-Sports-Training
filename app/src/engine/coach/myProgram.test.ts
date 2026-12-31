import { describe, expect, it } from 'vitest';
import type { Session } from '../types';
import {
  canOfferMove,
  checkInKindFor,
  compareTests,
  comparisonPair,
  currentWeekN,
  deltaText,
  displayWeeks,
  headerLine,
  isProgramComplete,
  itemName,
  makeRestDay,
  moveOptions,
  nextOfKind,
  pointsText,
  postTestDate,
  programEnd,
  weekStrip,
  workoutTotals,
} from './myProgram';
import { defaultProfile, type FitnessTestRecord, type PlannedWorkout, type Program, type ProgramWeek } from './types';
import { TEST_KIND_LABEL } from './fitnessTestLabels';

const WS = '2025-01-06'; // Monday
const item = (id: string, day: number, over: Partial<PlannedWorkout> = {}): PlannedWorkout => ({
  id,
  day: day as PlannedWorkout['day'],
  kind: 'workout',
  type: 'strength',
  intensity: 'hard',
  minutes: 30,
  ...over,
});
const week = (items: PlannedWorkout[], n = 1, weekStart = WS): ProgramWeek => ({ programId: 'p', n, weekStart, phase: 'build', focus: 'f', items, notes: [] });
const program = (over: Partial<Program> = {}): Program => ({ id: 'p', weeks: 12, startDate: WS, firstWeekStart: WS, status: 'active', testChoice: 'week1', createdAt: WS, ...over });
const sess = (id: string, date: string, type: Session['type'] = 'strength'): Session =>
  ({ id, type, title: id, startedAt: `${date}T10:00:00`, finishedAt: `${date}T11:00:00`, items: [] }) as Session;
const test = (id: string, date: string, kind: FitnessTestRecord['kind'], raw: [number, number, number], total?: number): FitnessTestRecord => ({
  id,
  date,
  kind,
  raw: { pushups: raw[0], situps: raw[1], runSeconds: raw[2] },
  scoring: total == null ? null : { ageGroup: '22-26', sex: 'male' },
  points: total == null ? null : { pushups: total / 3, situps: total / 3, run: total / 3, total },
  programId: 'p',
});

describe('weekStrip', () => {
  const w = week([item('a', 0), item('b', 2, { type: 'run', intensity: 'moderate' }), item('c', 4, { type: 'yoga', intensity: 'easy' }), item('d', 5, { type: 'run' })]);
  it('marks done, missed, today and planned, and rest days', () => {
    const done = { ...w, items: w.items.map((i) => (i.id === 'a' ? { ...i, done: 's1' } : i)) };
    const cells = weekStrip(done, '2025-01-10'); // Friday
    expect(cells).toHaveLength(7);
    expect(cells.map((c) => c.state)).toEqual(['done', 'rest', 'missed', 'rest', 'today', 'planned', 'rest']);
    expect(cells[2].type).toBe('run');
  });
  it('shows the test before the workout and the check-in last on a shared day', () => {
    const t = week([item('w', 0), item('c', 0, { kind: 'checkin', type: undefined }), item('t', 3, { kind: 'test', type: undefined, variant: 'pre' }), item('c2', 3, { kind: 'checkin', type: undefined })]);
    const cells = weekStrip(t, '2025-01-01');
    expect(cells[0].kind).toBe('workout');
    expect(cells[3].kind).toBe('test');
  });
});

describe('displayWeeks', () => {
  it('fills done from sessions, tests and check-ins without touching the stored weeks', () => {
    const w = week([item('a', 0), item('t', 1, { kind: 'test', type: undefined, variant: 'pre' }), item('c', 0, { kind: 'checkin', type: undefined })]);
    const [d] = displayWeeks([w], [sess('s1', '2025-01-06')], [test('t1', '2025-01-07', 'pre', [30, 30, 1000])], [{ weekStart: WS, kind: 'start', photoIds: [], doneAt: 'x' }]);
    expect(d.items.every((i) => !!i.done)).toBe(true);
    expect(w.items.some((i) => i.done)).toBe(false);
  });
  it('ignores tests from another program', () => {
    const w = week([item('t', 1, { kind: 'test', type: undefined, variant: 'pre' })]);
    const other = { ...test('t1', '2025-01-07', 'pre', [1, 1, 1000]), programId: 'q' };
    expect(displayWeeks([w], [], [other], [])[0].items[0].done).toBeUndefined();
  });
});

describe('totals and header', () => {
  it('counts finished and planned workouts only', () => {
    const w = week([item('a', 0, { done: 's' }), item('b', 1), item('t', 2, { kind: 'test', type: undefined, variant: 'pre' })]);
    expect(workoutTotals([w])).toEqual({ planned: 2, finished: 1 });
  });
  it('writes the header line for each state', () => {
    const ws = [week([], 1, WS), week([], 2, '2025-01-13')];
    expect(headerLine(program(), ws, '2025-01-14')).toBe('12-week program · Week 2 of 12 · Build');
    expect(headerLine(program(), ws, '2024-12-30')).toContain('Starts');
    expect(headerLine(program(), ws, '2025-03-01')).toContain('Program ended');
    expect(headerLine(program({ status: 'paused' }), ws, '2025-01-14')).toBe('12-week program · Paused');
  });
  it('finds the end, the post-test date, the opening week and the next due item', () => {
    const ws = [week([item('c', 0, { kind: 'checkin', type: undefined })], 1, WS), week([item('p', 6, { kind: 'test', type: undefined, variant: 'post' })], 2, '2025-01-13')];
    expect(programEnd(ws)).toBe('2025-01-19');
    expect(postTestDate(ws)).toBe('2025-01-19');
    expect(currentWeekN(ws, '2025-01-14')).toBe(2);
    expect(currentWeekN(ws, '2024-12-01')).toBe(1);
    expect(currentWeekN(ws, '2026-01-01')).toBe(2);
    expect(nextOfKind(ws, 'checkin', '2025-01-08')).toMatchObject({ date: WS, due: true });
    expect(nextOfKind(ws, 'test', '2025-01-08')).toMatchObject({ date: '2025-01-19', due: false, name: 'Post-test · Physical Fitness Test' });
  });
  it('picks the check-in kind', () => {
    expect(checkInKindFor(program(), week([], 0))).toBe('start');
    expect(checkInKindFor(program(), week([], 1))).toBe('start');
    expect(checkInKindFor(program({ testChoice: 'before' }), week([], 1))).toBe('weekly');
    expect(checkInKindFor(program(), week([], 12))).toBe('end');
  });
  it('uses milestone labels and displays legacy Practice records generically', () => {
    expect(TEST_KIND_LABEL).toEqual({
      pre: 'Pre-test · Physical Fitness Test',
      mid: 'Benchmark test · Physical Fitness Test',
      post: 'Post-test · Physical Fitness Test',
      practice: 'Physical Fitness Test',
    });
  });
  it('names items', () => {
    expect(itemName(item('a', 0, { type: 'run', variant: 'speed' }))).toBe('Speed run');
    expect(itemName(item('a', 0, { kind: 'test', variant: 'mid' }))).toBe('Benchmark test · Physical Fitness Test');
  });
});

describe('isProgramComplete', () => {
  const ws = [week([], 1, WS)];
  it('is true with a post-test, a complete status or a past end date', () => {
    expect(isProgramComplete(program(), ws, [test('x', '2025-01-12', 'post', [1, 1, 1])], '2025-01-08')).toBe(true);
    expect(isProgramComplete(program({ status: 'complete' }), ws, [], '2025-01-08')).toBe(true);
    expect(isProgramComplete(program(), ws, [], '2025-01-13')).toBe(true);
  });
  it('is false while running, on the last day, while paused, or with another program’s post-test', () => {
    expect(isProgramComplete(program(), ws, [], '2025-01-12')).toBe(false);
    expect(isProgramComplete(program({ status: 'paused' }), ws, [], '2025-06-01')).toBe(false);
    expect(isProgramComplete(program(), ws, [{ ...test('x', '2025-01-12', 'post', [1, 1, 1]), programId: 'q' }], '2025-01-08')).toBe(false);
  });
});

describe('test comparison', () => {
  const a = test('a', '2025-01-06', 'pre', [30, 40, 1000], 150);
  const b = test('b', '2025-03-30', 'post', [42, 38, 955], 180);
  it('needs two different tests', () => {
    expect(comparisonPair([a])).toBeNull();
    const p = comparisonPair([b, a]);
    expect(p?.start.id).toBe('a');
    expect(p?.latest.id).toBe('b');
  });
  it('gives raw and points deltas', () => {
    const c = compareTests(a, b);
    expect(c.events.map((e) => e.delta)).toEqual([12, -2, -45]);
    expect(c.events.map((e) => e.pointsDelta)).toEqual([10, 10, 10]);
    expect(c.totalDelta).toBe(30);
  });
  it('leaves points out when a test has none', () => {
    const c = compareTests(test('x', '2025-01-01', 'practice', [10, 10, 900]), b);
    expect(c.totalDelta).toBeNull();
    expect(c.events[0].pointsDelta).toBeNull();
  });
  it('words the changes neutrally', () => {
    expect(deltaText('pushups', 12)).toBe('+12 push-ups');
    expect(deltaText('pushups', 1)).toBe('+1 push-up');
    expect(deltaText('situps', -2)).toBe('-2 sit-ups');
    expect(deltaText('run', -45)).toBe('-0:45 on the run');
    expect(deltaText('run', 75)).toBe('+1:15 on the run');
    expect(deltaText('run', 0)).toBe('no change');
    expect(pointsText(8)).toBe('+8 points');
    expect(pointsText(-1)).toBe('-1 point');
  });
});

describe('moving and rest days', () => {
  const profile = { ...defaultProfile(3), days: [0, 1, 2, 3, 4, 5, 6] as never };
  const w = week([item('s1', 0), item('r1', 2, { type: 'run', intensity: 'moderate' })]);
  it('offers a move only for undone workouts from today on', () => {
    expect(canOfferMove(w, w.items[0], '2025-01-06')).toBe(true);
    expect(canOfferMove(w, w.items[0], '2025-01-07')).toBe(false);
    expect(canOfferMove(w, { ...w.items[0], done: 's' }, '2025-01-06')).toBe(false);
    expect(canOfferMove(w, { ...w.items[0], kind: 'test' }, '2025-01-06')).toBe(false);
  });
  it('lists later days with the rule for each rejected one', () => {
    const opts = moveOptions(w, w.items[0], profile, '2025-01-06');
    expect(opts.map((o) => o.day)).toEqual([1, 2, 3, 4, 5, 6]);
    const wed = opts.find((o) => o.day === 2);
    expect(wed?.ok).toBe(false);
    expect(wed?.rule).toBeTruthy();
    expect(opts.some((o) => o.ok)).toBe(true);
    expect(moveOptions(w, w.items[0], profile, '2025-01-08').every((o) => o.day >= 2)).toBe(true);
  });
  it('removes the item and records a note', () => {
    const r = makeRestDay(w, 's1');
    expect(r.items.map((i) => i.id)).toEqual(['r1']);
    expect(r.notes).toEqual(['Strength on Monday became a rest day.']);
    expect(makeRestDay(w, 'nope')).toBe(w);
  });
});
