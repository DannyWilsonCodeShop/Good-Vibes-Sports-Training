import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { CheckInRecord, PhotoRecord } from './coach/types';
import { defaultComparePair, groupByWeek, photoFor, removePhotoFromCheckIn } from './photoTimeline';
import { photoKey } from './photos';

let n = 0;
const photo = (weekStart: string, angle: PhotoRecord['angle'], kind: PhotoRecord['kind'], date = weekStart): PhotoRecord => ({
  id: `p${++n}`,
  date,
  angle,
  kind,
  key: `photos/u/p${n}.jpg`,
  bytes: 1,
  w: 1,
  h: 1,
  weekStart,
});

describe('photoKey', () => {
  it('builds the per-user key', () => expect(photoKey('abc', 'id1')).toBe('photos/abc/id1.jpg'));
});

describe('groupByWeek', () => {
  it('groups by week, newest first, angles in order, with a kind per week', () => {
    const g = groupByWeek([
      photo('2026-01-05', 'side', 'start'),
      photo('2026-01-12', 'front', 'weekly'),
      photo('2026-01-05', 'front', 'start'),
    ]);
    expect(g.map((x) => x.weekStart)).toEqual(['2026-01-12', '2026-01-05']);
    expect(g[1].kind).toBe('start');
    expect(g[1].photos.map((p) => p.angle)).toEqual(['front', 'side']);
  });
  it('keeps every photo exactly once', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            w: fc.constantFrom('2026-01-05', '2026-01-12', '2026-01-19'),
            a: fc.constantFrom<PhotoRecord['angle']>('front', 'side', 'back'),
            k: fc.constantFrom<PhotoRecord['kind']>('start', 'weekly', 'end'),
          }),
          { maxLength: 20 },
        ),
        (rows) => {
          const list = rows.map((r) => photo(r.w, r.a, r.k));
          const g = groupByWeek(list);
          expect(g.flatMap((x) => x.photos).length).toBe(list.length);
          const weeks = g.map((x) => x.weekStart);
          expect([...weeks].sort().reverse()).toEqual(weeks);
        },
      ),
    );
  });
});

describe('defaultComparePair', () => {
  it('is null with no photo of the angle', () => {
    expect(defaultComparePair([photo('2026-01-05', 'front', 'start')], 'side')).toBeNull();
  });
  it('uses Start and End when both exist', () => {
    const ps = [photo('2026-01-05', 'front', 'start'), photo('2026-01-12', 'front', 'weekly'), photo('2026-03-30', 'front', 'end'), photo('2026-02-02', 'front', 'weekly')];
    expect(defaultComparePair(ps, 'front')).toEqual({ a: '2026-01-05', b: '2026-03-30' });
  });
  it('uses Start and the latest week without an End', () => {
    const ps = [photo('2026-01-05', 'front', 'start'), photo('2026-01-12', 'front', 'weekly'), photo('2026-01-19', 'front', 'weekly')];
    expect(defaultComparePair(ps, 'front')).toEqual({ a: '2026-01-05', b: '2026-01-19' });
  });
  it('has no second week when only one week has the angle', () => {
    expect(defaultComparePair([photo('2026-01-05', 'back', 'start')], 'back')).toEqual({ a: '2026-01-05', b: null });
  });
  it('falls back to the first and latest week without a Start', () => {
    const ps = [photo('2026-01-12', 'side', 'weekly'), photo('2026-01-19', 'side', 'weekly')];
    expect(defaultComparePair(ps, 'side')).toEqual({ a: '2026-01-12', b: '2026-01-19' });
  });
});

describe('photoFor', () => {
  it('picks the most recent photo of the week and angle', () => {
    const early = photo('2026-01-05', 'front', 'start', '2026-01-05');
    const late = photo('2026-01-05', 'front', 'start', '2026-01-07');
    expect(photoFor([early, late], '2026-01-05', 'front')).toBe(late);
    expect(photoFor([early], '2026-01-05', 'side')).toBeNull();
  });
});

describe('removePhotoFromCheckIn', () => {
  const c: CheckInRecord = { weekStart: '2026-01-05', kind: 'start', bodyWeightId: 'w1', photoIds: ['a', 'b'], doneAt: 'x' };
  it('removes only that id and keeps the rest', () => {
    expect(removePhotoFromCheckIn(c, 'a')).toEqual({ ...c, photoIds: ['b'] });
  });
  it('returns the same record when the id is not there', () => {
    expect(removePhotoFromCheckIn(c, 'z')).toBe(c);
  });
});
