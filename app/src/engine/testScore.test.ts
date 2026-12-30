import { describe, expect, it } from 'vitest';
import { SCORE_TABLES } from '../data/testScoreTables';
import { formatRun, parseRun, pushupPoints, runPoints, scoreTest, situpPoints } from './testScore';
import { AGE_GROUPS } from './coach/types';

const mmss = (s: string) => parseRun(s) as number;

describe('Fitness test score anchors', () => {
  it('male 17-21', () => {
    expect(pushupPoints(71, '17-21', 'male')).toBe(100);
    expect(pushupPoints(42, '17-21', 'male')).toBe(60);
    expect(pushupPoints(41, '17-21', 'male')).toBeLessThan(60);
    expect(situpPoints(78, '17-21', 'male')).toBe(100);
    expect(situpPoints(53, '17-21', 'male')).toBe(60);
    expect(runPoints(mmss('13:00'), '17-21', 'male')).toBe(100);
    expect(runPoints(mmss('15:54'), '17-21', 'male')).toBe(60);
  });
  it('female 17-21', () => {
    expect(pushupPoints(42, '17-21', 'female')).toBe(100);
    expect(pushupPoints(19, '17-21', 'female')).toBe(60);
    expect(situpPoints(78, '17-21', 'female')).toBe(100);
    expect(situpPoints(53, '17-21', 'female')).toBe(60);
    expect(runPoints(mmss('15:36'), '17-21', 'female')).toBe(100);
    expect(runPoints(mmss('18:54'), '17-21', 'female')).toBe(60);
  });
  it('other groups: 100-point and 60-point values', () => {
    // [group, sex, pu100, pu60, su100, su60, run100, run60]
    const rows: [Parameters<typeof pushupPoints>[1], Parameters<typeof pushupPoints>[2], number, number, number, number, string, string][] = [
      ['32-36', 'male', 75, 36, 76, 42, '13:18', '17:42'],
      ['42-46', 'female', 37, 12, 72, 32, '17:24', '23:42'],
      ['62+', 'male', 50, 16, 63, 26, '15:42', '20:00'],
      ['27-31', 'female', 50, 17, 82, 45, '15:48', '20:30'],
    ];
    for (const [g, s, pu100, pu60, su100, su60, r100, r60] of rows) {
      expect(pushupPoints(pu100, g, s)).toBe(100);
      expect(pushupPoints(pu60, g, s)).toBe(60);
      expect(pushupPoints(pu60 - 1, g, s)).toBeLessThan(60);
      expect(situpPoints(su100, g, s)).toBe(100);
      expect(situpPoints(su60, g, s)).toBe(60);
      expect(situpPoints(su60 - 1, g, s)).toBeLessThan(60);
      expect(runPoints(mmss(r100), g, s)).toBe(100);
      expect(runPoints(mmss(r60), g, s)).toBe(60);
      expect(runPoints(mmss(r60) + 1, g, s)).toBeLessThan(60);
    }
  });
  it('uses the 2010 form for sit-up cells that the 2021 reprint changed', () => {
    expect(situpPoints(34, '47-51', 'male')).toBe(64);
    expect(situpPoints(56, '57-61', 'female')).toBe(91);
    expect(situpPoints(55, '62+', 'male')).toBe(91);
  });
});

describe('run time rounding and range', () => {
  it('rounds a time up to the next listed row', () => {
    expect(runPoints(mmss('15:55'), '17-21', 'male')).toBe(59);
    expect(runPoints(mmss('15:49'), '17-21', 'male')).toBe(runPoints(mmss('15:54'), '17-21', 'male'));
    expect(runPoints(mmss('13:01'), '17-21', 'male')).toBe(runPoints(mmss('13:06'), '17-21', 'male'));
  });
  it('faster than the 100-point time scores 100, slower than the table scores 0', () => {
    expect(runPoints(mmss('9:00'), '17-21', 'male')).toBe(100);
    expect(runPoints(mmss('40:00'), '17-21', 'male')).toBe(0);
    expect(runPoints(mmss('40:00'), '62+', 'female')).toBe(0);
  });
  it('out-of-range reps', () => {
    expect(pushupPoints(500, '17-21', 'male')).toBe(100);
    expect(situpPoints(500, '62+', 'female')).toBe(100);
    expect(pushupPoints(0, '17-21', 'male')).toBe(0);
    expect(pushupPoints(4, '42-46', 'male')).toBe(0);
    expect(situpPoints(20, '17-21', 'male')).toBe(0);
    expect(pushupPoints(-3, '17-21', 'male')).toBe(0);
    expect(pushupPoints(Number.NaN, '17-21', 'male')).toBe(0);
    expect(pushupPoints(42.9, '17-21', 'male')).toBe(pushupPoints(42, '17-21', 'male'));
  });
});

describe('table sanity', () => {
  it('is non-decreasing in reps, non-increasing in run time, within 0-100', () => {
    for (const g of AGE_GROUPS) {
      for (const s of ['male', 'female'] as const) {
        const t = SCORE_TABLES[g][s];
        for (let i = 1; i < t.pushups.length; i++) expect(t.pushups[i]).toBeGreaterThanOrEqual(t.pushups[i - 1]);
        for (let i = 1; i < t.situps.length; i++) expect(t.situps[i]).toBeGreaterThanOrEqual(t.situps[i - 1]);
        for (let i = 1; i < t.run.length; i++) {
          expect(t.run[i].seconds).toBe(t.run[i - 1].seconds + 6);
          expect(t.run[i].points).toBeLessThanOrEqual(t.run[i - 1].points);
        }
        expect(t.pushups[t.pushups.length - 1]).toBe(100);
        expect(t.situps[t.situps.length - 1]).toBe(100);
        expect(t.run[0].points).toBe(100);
        expect(Math.max(...t.pushups, ...t.situps)).toBeLessThanOrEqual(100);
      }
    }
  });
});

describe('scoreTest', () => {
  const sc = { ageGroup: '17-21', sex: 'male' } as const;
  it('totals and thresholds', () => {
    const r = scoreTest({ pushups: 71, situps: 53, runSeconds: mmss('15:54') }, sc)!;
    expect(r).toMatchObject({ pushups: 100, situps: 60, run: 60, total: 220, eventsAt60: [true, true, true], totalAt180: true });
  });
  it('fails an event below 60 and counts null events as 0', () => {
    const r = scoreTest({ pushups: 41, situps: null, runSeconds: null }, sc)!;
    expect(r.situps).toBe(0);
    expect(r.run).toBe(0);
    expect(r.eventsAt60).toEqual([false, false, false]);
    expect(r.totalAt180).toBe(false);
  });
  it('returns null when scoring is null', () => {
    expect(scoreTest({ pushups: 50, situps: 50, runSeconds: 900 }, null)).toBeNull();
  });
});

describe('run time helpers', () => {
  it('formats and parses', () => {
    expect(formatRun(975)).toBe('16:15');
    expect(formatRun(605)).toBe('10:05');
    expect(parseRun('16:15')).toBe(975);
    expect(parseRun(' 9:05 ')).toBe(545);
    expect(parseRun('16:75')).toBeNull();
    expect(parseRun('abc')).toBeNull();
    expect(parseRun('1615')).toBeNull();
    expect(parseRun('')).toBeNull();
  });
});
