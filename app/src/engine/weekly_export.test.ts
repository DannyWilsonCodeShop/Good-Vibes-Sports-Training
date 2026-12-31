import { describe, expect, it } from 'vitest';
import { CSV_HEADER, recordsCsv } from './export';
import { buildYogaSession, finishYogaSession, flowFor, skipPose, yogaPosesDone } from './yoga';
import type { Session } from './types';
import { streak, weekStart, weeklyStats } from './weekly';

const at = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h).toISOString();

const workout = (startedAt: string, extra: Partial<Session> = {}): Session => ({
  id: startedAt,
  type: 'strength',
  title: 'Push Day',
  goal: 'strength',
  unit: 'lb',
  startedAt,
  finishedAt: startedAt,
  durationSec: 3600,
  items: [],
  ...extra,
});

describe('weekStart', () => {
  it('is the Monday of the week', () => {
    expect(weekStart(new Date(2027, 0, 20)).getDate()).toBe(18); // Wed Jan 20 -> Mon Jan 18
    expect(weekStart(new Date(2027, 0, 24)).getDate()).toBe(18); // Sun Jan 24 -> Mon Jan 18
    expect(weekStart(new Date(2027, 0, 25)).getDate()).toBe(25); // Mon
  });
});

describe('weeklyStats', () => {
  const now = new Date(2027, 0, 20, 12); // Wed
  const sessions = [
    workout(at(2027, 1, 18), { weeklyGoal: 3 }),
    workout(at(2027, 1, 19), { weeklyGoal: 3 }),
    workout(at(2027, 1, 11), { weeklyGoal: 2 }),
    workout(at(2027, 1, 13), { weeklyGoal: 2 }),
    workout(at(2027, 1, 14), { finishedAt: undefined }),
  ];
  it('counts finished workouts per Monday-Sunday week', () => {
    const s = weeklyStats(sessions, 3, now, 3);
    expect(s.map((w) => w.start)).toEqual(['2027-01-04', '2027-01-11', '2027-01-18']);
    expect(s.map((w) => w.count)).toEqual([0, 2, 2]);
  });
  it('keeps the goal that was set in past weeks', () => {
    const s = weeklyStats(sessions, 3, now, 3);
    expect(s[1]).toMatchObject({ goal: 2, met: true });
    expect(s[2]).toMatchObject({ goal: 3, met: false });
  });
  it('streak ignores an unfinished current week', () => {
    expect(streak(weeklyStats(sessions, 3, now, 3))).toBe(1);
  });
});

describe('recordsCsv', () => {
  it('writes one dated row per set and per height, with escaping', () => {
    const s = workout(at(2027, 1, 18), {
      items: [
        {
          key: 'bench-press',
          name: 'Bench Press',
          group: 'Chest',
          tracking: 'weighted',
          targetSets: 2,
          activeSec: 300,
          sets: [
            { weight: 120, reps: 8, at: at(2027, 1, 18, 10) },
            { weight: 125, reps: 7, at: at(2027, 1, 18, 11) },
          ],
        },
        { key: 'dips', name: 'Dips, weighted "x"', group: 'Chest', tracking: 'bodyweight', targetSets: 1, activeSec: 0, sets: [] },
      ],
    });
    const csv = recordsCsv([s], [{ id: 'h', date: '2027-01-19', inches: 24.5 }]);
    const lines = csv.trim().split('\r\n');
    expect(lines[0]).toBe(CSV_HEADER.join(','));
    expect(lines).toHaveLength(5);
    expect(lines[1]).toContain('2027-01-18,10:00,Strength,Push Day,Strength,Chest,Bench Press,1,120,lb,8,reps');
    expect(lines.some((l) => l.includes('"Dips, weighted ""x"""') && l.endsWith('skipped' + ','.repeat(CSV_HEADER.length - 18)))).toBe(true);
    expect(lines[4]).toContain('2027-01-19,,Plyometrics,Vertical jump');
    expect(lines[4]).toContain('24.5,inches');
  });

  it('writes one row per yoga session', () => {
    const s = buildYogaSession('short', 'y1', new Date(2027, 0, 18, 10).getTime());
    const done = { ...finishYogaSession({ ...s, yoga: { ...s.yoga!, skippedMs: 0 } }, new Date(2027, 0, 18, 10, 20).getTime()) };
    const lines = recordsCsv([done], []).trim().split('\r\n');
    expect(lines).toHaveLength(2);
    const cols = lines[1].split(',');
    expect(cols.slice(0, 4)).toEqual(['2027-01-18', '10:00', 'Yoga', 'Short flow']);
    expect(cols[16]).toBe('20');
    expect(cols[20]).toMatch(/^\d+ poses$/);
  });
  it('yoga row counts only completed poses and time spent', () => {
    const t0 = new Date(2027, 0, 18, 10).getTime();
    const s = buildYogaSession('short', 'y2', t0);
    const y = skipPose(s.yoga!, flowFor('short'), t0 + 1000);
    const done = finishYogaSession({ ...s, yoga: y }, t0 + 10 * 60000 - 0);
    const cols = recordsCsv([done], []).trim().split('\r\n')[1].split(',');
    expect(cols[16]).toBe('10'); // wall-clock minutes; the skipped jump is not added
    expect(cols[20]).toBe(`${yogaPosesDone(done)} poses`);
    expect(yogaPosesDone(done)).toBeLessThan(done.items.length);
  });

  const bench = (warmup?: { weight: number; reps: number; at: string }) => ({
    key: 'bench-press',
    name: 'Bench Press',
    group: 'Chest',
    tracking: 'weighted' as const,
    targetSets: 1,
    activeSec: 0,
    ...(warmup ? { warmup } : {}),
    sets: [{ weight: 120, reps: 8, at: at(2027, 1, 18, 11) }],
  });

  it('writes a W / warm-up row before the working sets', () => {
    const s = workout(at(2027, 1, 18), { items: [bench({ weight: 60, reps: 10, at: at(2027, 1, 18, 10) })] });
    const lines = recordsCsv([s], []).trim().split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain('Bench Press,W,60,lb,10,reps');
    expect(lines[1].endsWith('warm-up' + ','.repeat(CSV_HEADER.length - 18))).toBe(true);
    expect(lines[2]).toContain('Bench Press,1,120,lb,8,reps');
    expect(lines[2].endsWith('done' + ','.repeat(CSV_HEADER.length - 18))).toBe(true);
  });

  it('writes no row for a skipped warm-up', () => {
    const s = workout(at(2027, 1, 18), { items: [bench({ weight: 0, reps: 0, at: at(2027, 1, 18, 10) })] });
    const lines = recordsCsv([s], []).trim().split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines.some((l) => l.includes('warm-up'))).toBe(false);
  });

  it('writes body-weight rows with date, weight and unit', () => {
    const csv = recordsCsv([], [], [{ id: 'b', date: '2027-01-20', weight: 150.5, unit: 'lb' }]);
    const lines = csv.trim().split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe('2027-01-20,,Body weight,Body weight,,,Body weight,,150.5,lb,150.5,lb,,,,,,measured,,,,,,,,,,,,');
  });
  it('marks body weights that belong to a check-in', () => {
    const w = [
      { id: 'a', date: '2027-01-20', weight: 150.5, unit: 'lb' as const },
      { id: 'b', date: '2027-01-27', weight: 151, unit: 'lb' as const },
    ];
    const lines = recordsCsv([], [], w, [], [{ weekStart: '2027-01-25', kind: 'weekly', bodyWeightId: 'b', photoIds: [], doneAt: 'x' }]).trim().split('\r\n');
    const status = (l: string) => l.split(',')[CSV_HEADER.indexOf('status')];
    expect(status(lines[1])).toBe('measured');
    expect(status(lines[2])).toBe('check-in');
  });
  it('keeps the original columns in place and adds the fitness test columns at the end', () => {
    expect(CSV_HEADER.slice(0, 22).join(',')).toBe(
      'date,time,training,workout,goal,group,exercise,set,weight,unit,value,value_type,target_reps,exercise_time_sec,exercise_started,exercise_ended,workout_minutes,status,play_minutes,break_minutes,focus,notes',
    );
    expect(CSV_HEADER.slice(22)).toEqual(['test_kind', 'pushups', 'situps', 'run_time', 'points_pushups', 'points_situps', 'points_run', 'points_total']);
  });
  it('writes a row per fitness test with raw results and points', () => {
    const t = (over: object) => ({
      id: 't',
      date: '2027-02-01',
      kind: 'pre' as const,
      raw: { pushups: 40, situps: 50, runSeconds: 975 },
      scoring: { ageGroup: '22-26' as const, sex: 'male' as const },
      points: { pushups: 60, situps: 70, run: 80, total: 210 },
      ...over,
    });
    const lines = recordsCsv([], [], [], [t({}), t({ id: 'u', date: '2027-02-02', kind: 'practice', scoring: null, points: null })]).trim().split('\r\n');
    expect(lines).toHaveLength(3);
    const row = lines[1].split(',');
    expect(row).toHaveLength(CSV_HEADER.length);
    expect(row.slice(0, 4)).toEqual(['2027-02-01', '', 'Physical Fitness Test', 'Pre-test · Physical Fitness Test']);
    expect(row[CSV_HEADER.indexOf('status')]).toBe('done');
    expect(row.slice(22)).toEqual(['pre', '40', '50', '16:15', '60', '70', '80', '210']);
    const raw = lines[2].split(',');
    expect(raw.slice(0, 4)).toEqual(['2027-02-02', '', 'Physical Fitness Test', 'Physical Fitness Test']);
    expect(raw.slice(22)).toEqual(['practice', '40', '50', '16:15', '', '', '', '']);
  });

  const openPlay = (extra: Partial<NonNullable<Session['openPlay']>> = {}): Session => {
    const start = new Date(2027, 0, 18, 16, 0).getTime();
    const min = 60000;
    return {
      id: 'op',
      type: 'hoops',
      mode: 'openplay',
      title: 'Open Play',
      startedAt: new Date(start).toISOString(),
      finishedAt: new Date(start + 60 * min).toISOString(),
      durationSec: 45 * 60,
      items: [],
      openPlay: { startedAt: start, endedAt: start + 60 * min, breaks: [{ start: start + 20 * min, end: start + 35 * min }], ...extra },
    };
  };

  it('writes one open play row with play and break minutes, focus and escaped notes', () => {
    const s = openPlay({ focus: 'Left hand, "weak" side', notes: 'Good run,\nneed "more" conditioning' });
    const csv = recordsCsv([s], []);
    const body = csv.slice(CSV_HEADER.join(',').length + 2);
    expect(body).toBe(
      '2027-01-18,16:00,Open play,Open Play,,,,,,,,,,,' +
        `${s.startedAt},${s.finishedAt},45,done,45,15,"Left hand, ""weak"" side","Good run,\nneed ""more"" conditioning"${','.repeat(CSV_HEADER.length - 22)}\r\n`,
    );
  });

  it('writes empty focus and notes cells for open play without them', () => {
    const lines = recordsCsv([openPlay()], []).trim().split('\r\n');
    expect(lines).toHaveLength(2);
    const cols = lines[1].split(',');
    expect(cols).toHaveLength(CSV_HEADER.length);
    expect(cols.slice(18, 22)).toEqual(['45', '15', '', '']);
    expect(cols[2]).toBe('Open play');
  });

  it('keeps other rows unchanged beside an open play row', () => {
    const w = workout(at(2027, 1, 17), {
      items: [{ key: 'b', name: 'Bench', group: 'Chest', tracking: 'weighted', targetSets: 1, activeSec: 0, sets: [{ weight: 100, reps: 5, at: at(2027, 1, 17, 11) }] }],
    });
    const lines = recordsCsv([w, openPlay({ focus: 'x' })], []).trim().split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe(`2027-01-17,11:00,Strength,Push Day,Strength,Chest,Bench,1,100,lb,5,reps,,0,,,60,done${','.repeat(CSV_HEADER.length - 18)}`);
    expect(lines[2].split(',')).toHaveLength(CSV_HEADER.length);
  });
});
