import { describe, expect, it } from 'vitest';
import { ageGroupFor, checkInSk, defaultProfile, fitnessTestSk, photoSk, programWeekSk } from './types';

describe('defaultProfile', () => {
  it('uses the documented defaults', () => {
    const p = defaultProfile(4);
    expect(p).toMatchObject({
      v: 1,
      perWeek: 4,
      goals: ['general'],
      level: { lifting: 'some', running: 'some', yoga: 'some' },
      days: [0, 1, 2, 3, 4, 5, 6],
      backToBack: true,
      minutes: 45,
      equipment: { gym: false, dumbbells: false, court: false, route: false, mat: true },
      sport: { basketball: false, inSeason: false },
      avoid: [],
      skip: [],
      canRun20: false,
      yogaDay: true,
      adjust: true,
      scoring: null,
    });
  });
  it('keeps perWeek between 1 and 7', () => {
    expect(defaultProfile(0).perWeek).toBe(1);
    expect(defaultProfile(12).perWeek).toBe(7);
  });
});

describe('ageGroupFor', () => {
  it('handles group boundaries', () => {
    expect(ageGroupFor(17)).toBe('17-21');
    expect(ageGroupFor(21)).toBe('17-21');
    expect(ageGroupFor(22)).toBe('22-26');
    expect(ageGroupFor(26)).toBe('22-26');
    expect(ageGroupFor(27)).toBe('27-31');
    expect(ageGroupFor(57)).toBe('57-61');
    expect(ageGroupFor(61)).toBe('57-61');
    expect(ageGroupFor(62)).toBe('62+');
    expect(ageGroupFor(90)).toBe('62+');
  });
});

describe('sort keys', () => {
  it('builds the record keys', () => {
    expect(programWeekSk('p1', 3)).toBe('COACH#WEEK#p1#03');
    expect(programWeekSk('p1', 26)).toBe('COACH#WEEK#p1#26');
    expect(fitnessTestSk({ date: '2027-01-20', id: 'a' })).toBe('PTTEST#2027-01-20#a');
    expect(checkInSk({ weekStart: '2027-01-18' })).toBe('CHECKIN#2027-01-18');
    expect(photoSk({ date: '2027-01-20', id: 'a' })).toBe('PHOTO#2027-01-20#a');
  });
});
