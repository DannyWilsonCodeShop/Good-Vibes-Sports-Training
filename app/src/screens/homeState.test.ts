import { describe, expect, it } from 'vitest';
import type { Session, TrainingType } from '../engine/types';
import type { CaliPlan } from '../engine/coach/caliPlan';
import type { FitnessTestRecord, PlannedWorkout, Program, ProgramWeek } from '../engine/coach/types';
import {
  greetingFor,
  homeState,
  nextLine,
  plannedDetail,
  programProgress,
  progressLabels,
  resultDetail,
  rowDetail,
  rowName,
  trackRows,
  weekLine,
  type DetailCtx,
} from './homeState';

const MON = '2025-01-06';
const TUE = '2025-01-07';
const WED = '2025-01-08';
const program: Program = { id: 'p', weeks: 12, startDate: '2025-01-01', firstWeekStart: MON, status: 'active', testChoice: 'before', createdAt: '2025-01-01T00:00:00Z' };
const w = (id: string, day: number, type: TrainingType, variant?: PlannedWorkout['variant'], minutes = 40): PlannedWorkout => ({
  id,
  day: day as PlannedWorkout['day'],
  kind: 'workout',
  type,
  intensity: 'moderate',
  minutes,
  ...(variant ? { variant } : {}),
});
const checkin = (day: number): PlannedWorkout => ({ id: 'ck', day: day as PlannedWorkout['day'], kind: 'checkin', intensity: 'easy', minutes: 5 });
const test = (id: string, day: number, variant: 'pre' | 'post'): PlannedWorkout => ({ id, day: day as PlannedWorkout['day'], kind: 'test', intensity: 'hard', minutes: 30, variant });
const week = (items: PlannedWorkout[], n = 1, weekStart = MON): ProgramWeek => ({ programId: 'p', n, weekStart, phase: 'foundation', focus: '', items, notes: [] });
const sess = (id: string, type: TrainingType, date: string, extra: Partial<Session> = {}): Session =>
  ({ id, type, title: id, startedAt: `${date}T10:00:00`, finishedAt: `${date}T10:32:00`, durationSec: 32 * 60, items: [], ...extra }) as Session;
const ctx = (over: Partial<DetailCtx> = {}): DetailCtx => ({ sessions: [], tests: [], cali: new Map(), runUnit: 'mi', ...over });

describe('greetingFor', () => {
  it('uses Morning before 12, Afternoon before 17, else Evening', () => {
    expect(greetingFor(0, 'Danny')).toBe('Morning, Danny');
    expect(greetingFor(11, 'Danny')).toBe('Morning, Danny');
    expect(greetingFor(12, 'Danny')).toBe('Afternoon, Danny');
    expect(greetingFor(16, 'Danny')).toBe('Afternoon, Danny');
    expect(greetingFor(17, 'Danny')).toBe('Evening, Danny');
    expect(greetingFor(23, 'Danny')).toBe('Evening, Danny');
  });
  it('drops the name when there is none', () => {
    expect(greetingFor(8)).toBe('Morning');
    expect(greetingFor(8, '  ')).toBe('Morning');
    expect(greetingFor(20, undefined)).toBe('Evening');
  });
});

describe('programProgress', () => {
  // Pre-test on 2025-01-06 (week 1 Monday), post-test on 2025-01-26: 20 days.
  const weeks = [week([test('pre', 0, 'pre')], 0, MON), week([w('a', 1, 'run')], 1, '2025-01-13'), week([test('post', 6, 'post')], 2, '2025-01-20')];
  it('is 0 at the start test and 1 at the finish test', () => {
    expect(programProgress(program, weeks, '2025-01-06')).toBe(0);
    expect(programProgress(program, weeks, '2025-01-26')).toBe(1);
  });
  it('is the share of days passed in the middle', () => {
    expect(programProgress(program, weeks, '2025-01-16')).toBeCloseTo(0.5, 5);
    expect(programProgress(program, weeks, '2025-01-11')).toBeCloseTo(0.25, 5);
  });
  it('stays within 0 and 1 before the start and after the end', () => {
    expect(programProgress(program, weeks, '2024-12-01')).toBe(0);
    expect(programProgress(program, weeks, '2025-06-01')).toBe(1);
  });
  it('stops where a paused Program was paused, and is 1 when complete', () => {
    const paused: Program = { ...program, status: 'paused', pausedAt: '2025-01-11' };
    expect(programProgress(paused, weeks, '2025-01-24')).toBeCloseTo(0.25, 5);
    expect(programProgress(paused, weeks, '2025-01-08')).toBeCloseTo(0.1, 5);
    expect(programProgress({ ...program, status: 'complete' }, weeks, '2025-01-08')).toBe(1);
  });
  it('uses the Program start and the last day when no tests are scheduled', () => {
    const plain = [week([w('a', 1, 'run')], 1, MON), week([w('b', 1, 'run')], 2, '2025-01-13')];
    // 2025-01-01 to 2025-01-19 = 18 days; 2025-01-10 is 9 days in.
    expect(programProgress(program, plain, '2025-01-10')).toBeCloseTo(0.5, 5);
    expect(programProgress(program, [], '2025-01-10')).toBe(0);
  });
  it('labels the bar with the test dates, or the Program start', () => {
    const l = progressLabels(program, weeks);
    expect(l.left).toMatch(/^Pre-test · Physical Fitness Test · /);
    expect(l.right).toMatch(/^Post-test · Physical Fitness Test · /);
    expect(l.left).toContain('Jan');
    const plain = progressLabels(program, [week([w('a', 1, 'run')])]);
    expect(plain.left).toMatch(/^Start · /);
    expect(plain.right).toMatch(/^Finish · /);
  });
});

describe('weekLine', () => {
  it('shows week, total and phase, and a short line outside the Program', () => {
    expect(weekLine(program, [week([], 3)], TUE)).toBe('Week 3 of 12 · Foundation');
    expect(weekLine(program, [week([], 3)], '2025-03-01')).toBe('Program ended');
    expect(weekLine(program, [week([], 3)], '2024-12-01')).toMatch(/^Starts /);
    expect(weekLine({ ...program, status: 'paused' }, [week([], 3)], TUE)).toBe('Week 3 of 12 · Paused');
  });
});

describe('homeState', () => {
  const items = [w('d', 4, 'yoga'), w('a', 1, 'strength'), checkin(1), test('t', 1, 'pre'), w('b', 3, 'run')];
  const ws = [week(items)];
  it('lists the week in day order, with a test, then a workout, then a check-in on one day', () => {
    const s = homeState(program, ws, [], [], [], MON);
    expect(s.items.map((i) => i.id)).toEqual(['t', 'a', 'ck', 'b', 'd']);
  });
  it('is planned with today\'s item (a test comes first, as on Today)', () => {
    const s = homeState(program, ws, [], [], [], TUE);
    expect(s.kind).toBe('planned');
    expect(s.todayItem?.id).toBe('t');
    expect(s.next?.item.id).toBe('b');
    const noTest = homeState(program, [week([w('a', 1, 'strength'), w('b', 3, 'run')])], [], [], [], TUE);
    expect(noTest.todayItem?.id).toBe('a');
  });
  it('is done once today\'s item is finished, with the next item', () => {
    const only = [week([w('a', 1, 'strength'), w('b', 3, 'run')])];
    const s = homeState(program, only, [sess('s1', 'strength', TUE)], [], [], TUE);
    expect(s.kind).toBe('done');
    expect(s.doneItem?.id).toBe('a');
    expect(s.todayItem).toBeUndefined();
    expect(s.next?.item.id).toBe('b');
  });
  it('is rest on a day with nothing planned, with the next item and its date', () => {
    const s = homeState(program, [week([w('a', 1, 'strength'), w('b', 3, 'run')])], [], [], [], WED);
    expect(s.kind).toBe('rest');
    expect(s.next?.item.id).toBe('b');
    expect(s.next?.date).toBe('2025-01-09');
    expect(nextLine(s.next!)).toBe('Next: Thu · Run');
  });
  it('is rest outside the Program weeks, with no items', () => {
    const s = homeState(program, [week([w('a', 1, 'strength')])], [], [], [], '2025-03-01');
    expect(s.kind).toBe('rest');
    expect(s.items).toEqual([]);
  });
  it('is none without an active Program, and for a complete one', () => {
    expect(homeState(undefined, ws, [], [], [], TUE).kind).toBe('none');
    expect(homeState({ ...program, status: 'complete' }, ws, [], [], [], TUE).kind).toBe('none');
  });
  it('treats a paused Program like a rest day', () => {
    const s = homeState({ ...program, status: 'paused', pausedAt: MON }, ws, [], [], [], TUE);
    expect(s.kind).toBe('rest');
    expect(s.paused).toBe(true);
    expect(s.todayItem).toBeUndefined();
  });
  it('ignores weeks of another Program', () => {
    const other: ProgramWeek = { ...week([w('x', 1, 'run')]), programId: 'other' };
    expect(homeState(program, [other], [], [], [], TUE).items).toEqual([]);
  });
});

describe('trackRows', () => {
  const base = [w('a', 0, 'strength'), w('b', 1, 'run'), w('c', 3, 'yoga'), w('d', 5, 'hoops')];
  it('puts today\'s card in place of today\'s item, with earlier ones done or missed and later ones upcoming', () => {
    const rows = trackRows(homeState(program, [week(base)], [sess('s1', 'strength', MON)], [], [], TUE), TUE);
    expect(rows.map((r) => (r.kind === 'card' ? 'card' : `${r.item.id}:${r.state}`))).toEqual(['a:done', 'card', 'c:upcoming', 'd:upcoming']);
  });
  it('marks a past item that was not done as missed', () => {
    const rows = trackRows(homeState(program, [week(base)], [], [], [], TUE), TUE);
    expect(rows[0]).toMatchObject({ kind: 'item', state: 'missed' });
  });
  it('on a rest day puts the card between the earlier and later days', () => {
    const rows = trackRows(homeState(program, [week(base)], [], [], [], WED), WED);
    expect(rows.map((r) => (r.kind === 'card' ? 'card' : r.item.id))).toEqual(['a', 'b', 'card', 'c', 'd']);
  });
  it('marks the next item as up next after today is done', () => {
    const rows = trackRows(homeState(program, [week(base)], [sess('s1', 'run', TUE)], [], [], TUE), TUE);
    expect(rows.find((r) => r.kind === 'card')).toMatchObject({ state: 'done' });
    expect(rows.filter((r) => r.kind === 'item' && r.upNext).map((r) => (r.kind === 'item' ? r.item.id : ''))).toEqual(['c']);
  });
  it('has no rows without a Program and one card outside the weeks', () => {
    expect(trackRows(homeState(undefined, [], [], [], [], TUE), TUE)).toEqual([]);
    expect(trackRows(homeState(program, [week(base)], [], [], [], '2025-03-01'), '2025-03-01')).toEqual([{ kind: 'card', state: 'today' }]);
  });
});

describe('detail text', () => {
  const cali = (over: Partial<CaliPlan>): CaliPlan => ({ drills: [], conditioning: 'cd2', runDrills: false, easy: false, ...over });
  it('names each type', () => {
    expect(rowName(w('x', 0, 'strength'))).toBe('Strength');
    expect(rowName(w('x', 0, 'jump'))).toBe('Plyometrics');
    expect(rowName(w('x', 0, 'hoops', 'open'))).toBe('Basketball');
    expect(rowName(w('x', 0, 'run', 'speed'))).toBe('Run');
    expect(rowName(test('t', 0, 'post'))).toBe('Post-test · Physical Fitness Test');
    expect(rowName(checkin(0))).toBe('Check-in');
  });
  it('Strength: the plan day when known, with "up to"', () => {
    const it = w('s', 0, 'strength', undefined, 45);
    expect(plannedDetail(it, ctx({ strength: { itemId: 's', day: 'Push day' } }))).toBe('Push day · up to 45 min');
    expect(plannedDetail(it, ctx({ strength: { itemId: 'other', day: 'Push day' } }))).toBe('up to 45 min');
    expect(plannedDetail(it, ctx())).toBe('up to 45 min');
  });
  it('Calisthenics: the drill label from the plan', () => {
    const it = w('c', 0, 'calisthenics', undefined, 30);
    expect(plannedDetail(it, ctx({ cali: new Map([['c', cali({})]]) }))).toBe('Conditioning Drill 2 · 30 min');
    expect(plannedDetail(it, ctx({ cali: new Map([['c', cali({ easy: true })]]) }))).toBe('Easy: hip and stretch · 30 min');
    expect(plannedDetail(it, ctx())).toBe('Calisthenics · 30 min');
  });
  it('Yoga, Basketball, Run, Plyometrics, tests and check-ins', () => {
    expect(plannedDetail(w('y', 0, 'yoga', 'short', 30), ctx())).toBe('Short flow · 30 min');
    expect(plannedDetail(w('y', 0, 'yoga', 'full', 60), ctx())).toBe('Full flow · 60 min');
    expect(plannedDetail(w('h', 0, 'hoops', 'drills', 40), ctx())).toBe('Skill drills · 40 min');
    expect(plannedDetail(w('h', 0, 'hoops', 'open', 60), ctx())).toBe('Open play · 60 min');
    expect(plannedDetail(w('r', 0, 'run', 'speed', 25), ctx())).toBe('Intervals · 25 min');
    expect(plannedDetail(w('r', 0, 'run', undefined, 30), ctx())).toBe('30 min');
    expect(plannedDetail(w('j', 0, 'jump', undefined, 35), ctx())).toBe('35 min');
    expect(plannedDetail(test('t', 0, 'pre'), ctx())).toBe('Physical Fitness Test');
    expect(plannedDetail(checkin(0), ctx())).toBe('Weigh-in and photos · 2 min');
  });
  it('shows a run result in the user\'s unit and other results in minutes', () => {
    const run = sess('r1', 'run', TUE, { runData: { unit: 'mi', points: [], distanceM: 3379.8, splits: [], pausedTotalMs: 0 } });
    const doneRun = { ...w('r', 1, 'run'), done: 'r1' };
    expect(resultDetail(doneRun, ctx({ sessions: [run] }))).toBe('Done · 2.1 mi');
    expect(resultDetail(doneRun, ctx({ sessions: [run], runUnit: 'km' }))).toBe('Done · 3.4 km');
    const lift = sess('s1', 'strength', TUE);
    expect(rowDetail({ ...w('a', 1, 'strength'), done: 's1' }, ctx({ sessions: [lift] }))).toBe('Done · 32 min');
    expect(resultDetail({ ...w('a', 1, 'strength'), done: 'gone' }, ctx())).toBe('Done');
    const rec = { id: 'tt', points: { total: 210 } } as FitnessTestRecord;
    expect(resultDetail({ ...test('t', 1, 'pre'), done: 'tt' }, ctx({ tests: [rec] }))).toBe('Done · 210 points');
    expect(resultDetail({ ...checkin(1), done: 'x' }, ctx())).toBe('Done');
  });
});
