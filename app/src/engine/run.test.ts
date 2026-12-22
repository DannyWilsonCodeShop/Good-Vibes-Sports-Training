import { describe, expect, it } from 'vitest';
import { UNIT_M, addFix, currentPaceSec, distanceIn, elapsedSec, fmtPace, haversineM, newRun, pause, paceSec, resume, simplify, type Fix } from './run';

const T0 = Date.parse('2027-01-20T07:00:00Z');
// Moving due north: 1 degree latitude ~ 111,195 m.
const north = (m: number, sec: number, acc = 5): Fix => ({ lat: 33.75 + m / 111195, lng: -84.39, acc, t: T0 + sec * 1000 });

describe('haversine', () => {
  it('measures ~111 km per degree of latitude', () => {
    expect(haversineM({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(111195, -2);
  });
});

describe('addFix', () => {
  it('adds distance and records a split each mile', () => {
    let run = newRun('mi');
    const splits: number[] = [];
    // 9:00/mi = 2.98 m/s; a fix every 5 s for 2 miles.
    for (let s = 0; s <= 1080; s += 5) {
      const r = addFix(run, north((s * 1609.344) / 540, s), T0);
      run = r.run;
      splits.push(...r.newSplits);
    }
    expect(distanceIn(run)).toBeCloseTo(2, 1);
    expect(splits).toHaveLength(2);
    expect(splits[0]).toBeGreaterThan(535);
    expect(splits[0]).toBeLessThan(545);
    expect(fmtPace(paceSec(run.distanceM, 1080, 'mi'))).toBe('9:00');
  });

  it('ignores inaccurate fixes, jitter and GPS jumps', () => {
    let run = addFix(newRun('km'), north(0, 0), T0).run;
    run = addFix(run, north(10, 5, 80), T0).run; // bad accuracy
    expect(run.distanceM).toBe(0);
    run = addFix(run, north(1, 6), T0).run; // 1 m jitter
    expect(run.distanceM).toBe(0);
    run = addFix(run, north(500, 7), T0).run; // 500 m in 7 s
    expect(run.distanceM).toBe(0);
    run = addFix(run, north(20, 10), T0).run;
    expect(run.distanceM).toBeCloseTo(20, 0);
  });

  it('pauses: no distance or time while paused, no jump after resume', () => {
    let run = addFix(newRun('km'), north(0, 0), T0).run;
    run = addFix(run, north(30, 10), T0).run;
    run = pause(run, T0 + 10_000);
    run = addFix(run, north(200, 60), T0).run;
    expect(run.distanceM).toBeCloseTo(30, 0);
    run = resume(run, T0 + 70_000);
    expect(elapsedSec(run, T0, T0 + 80_000)).toBe(20);
    run = addFix(run, north(400, 75), T0).run; // first fix after resume: no jump
    expect(run.distanceM).toBeCloseTo(30, 0);
    run = addFix(run, north(420, 80), T0).run;
    expect(run.distanceM).toBeCloseTo(50, 0);
  });
});

describe('pace + simplify', () => {
  it('current pace from the recent stretch', () => {
    let run = newRun('km');
    for (let s = 0; s <= 120; s += 5) run = addFix(run, north(s * 3, s), T0).run; // 3 m/s
    expect(fmtPace(currentPaceSec(run))).toBe(fmtPace(UNIT_M.km / 3));
  });
  it('keeps routes small', () => {
    const pts: [number, number, number][] = Array.from({ length: 5000 }, (_, i) => [33 + i * 1e-5, -84 + Math.sin(i / 50) * 1e-4, i]);
    const s = simplify(pts, 1500);
    expect(s.length).toBeLessThanOrEqual(1500);
    expect(s[0]).toEqual(pts[0]);
    expect(s[s.length - 1]).toEqual(pts[pts.length - 1]);
  });
});
