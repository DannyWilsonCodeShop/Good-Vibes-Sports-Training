/**
 * GPS run tracking (pure logic, no device APIs): distance from GPS fixes with noise filtering,
 * pause-aware elapsed time, pace and splits per mile or kilometer.
 */

export type DistUnit = 'mi' | 'km';
export const UNIT_M: Record<DistUnit, number> = { mi: 1609.344, km: 1000 };

export interface Fix {
  lat: number;
  lng: number;
  /** Horizontal accuracy, meters. */
  acc: number;
  /** Epoch ms. */
  t: number;
}

export interface RunData {
  unit: DistUnit;
  /** Route as [lat, lng, seconds-since-start]. */
  points: [number, number, number][];
  distanceM: number;
  /** Seconds for each completed mile/km. */
  splits: number[];
  pausedTotalMs: number;
  pausedAt?: number;
  /** Last accepted fix (for distance between fixes). */
  last?: Fix;
}

export const MAX_ACCURACY_M = 35; // ignore fixes worse than this
export const MIN_STEP_M = 3; // ignore GPS jitter smaller than this
export const MAX_SPEED_MS = 12.5; // ~28 mph: anything faster is a GPS jump

export function newRun(unit: DistUnit): RunData {
  return { unit, points: [], distanceM: 0, splits: [], pausedTotalMs: 0 };
}

export function haversineM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371008.8;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Moving time in seconds at `now`, excluding pauses. */
export function elapsedSec(run: RunData, startedAtMs: number, now: number): number {
  const pausedNow = run.pausedAt ? now - run.pausedAt : 0;
  return Math.max(0, (now - startedAtMs - run.pausedTotalMs - pausedNow) / 1000);
}

export function pause(run: RunData, now: number): RunData {
  return run.pausedAt ? run : { ...run, pausedAt: now };
}

export function resume(run: RunData, now: number): RunData {
  if (!run.pausedAt) return run;
  // Drop `last` so distance does not jump across the paused stretch.
  return { ...run, pausedTotalMs: run.pausedTotalMs + (now - run.pausedAt), pausedAt: undefined, last: undefined };
}

export interface AddResult {
  run: RunData;
  /** Splits completed by this fix (seconds each), for call-outs. */
  newSplits: number[];
}

export function addFix(run: RunData, fix: Fix, startedAtMs: number): AddResult {
  if (run.pausedAt || !(fix.acc > 0) || fix.acc > MAX_ACCURACY_M) return { run, newSplits: [] };
  const sec = Math.round(elapsedSec(run, startedAtMs, fix.t) * 10) / 10;
  const point: [number, number, number] = [round5(fix.lat), round5(fix.lng), sec];
  if (!run.last) return { run: { ...run, last: fix, points: [...run.points, point] }, newSplits: [] };

  const d = haversineM(run.last, fix);
  const dt = (fix.t - run.last.t) / 1000;
  if (dt <= 0) return { run, newSplits: [] };
  if (d < MIN_STEP_M) return { run, newSplits: [] };
  if (d / dt > MAX_SPEED_MS) return { run, newSplits: [] };

  const distanceM = run.distanceM + d;
  const unitM = UNIT_M[run.unit];
  const splits = [...run.splits];
  const newSplits: number[] = [];
  while (Math.floor(distanceM / unitM) > splits.length) {
    // Interpolate the moment this mile/km was crossed.
    const target = (splits.length + 1) * unitM;
    const frac = (target - run.distanceM) / d;
    const lastSec = run.points.length ? run.points[run.points.length - 1][2] : 0;
    const crossSec = lastSec + (sec - lastSec) * Math.min(1, Math.max(0, frac));
    const split = Math.round(crossSec - splits.reduce((n, x) => n + x, 0));
    splits.push(split);
    newSplits.push(split);
  }
  return { run: { ...run, distanceM, splits, last: fix, points: [...run.points, point] }, newSplits };
}

const round5 = (x: number) => Math.round(x * 1e5) / 1e5;

/** Distance in the run's unit. */
export const distanceIn = (run: Pick<RunData, 'distanceM' | 'unit'>) => run.distanceM / UNIT_M[run.unit];

/** Seconds per mile/km, or null before there is enough distance. */
export function paceSec(distanceM: number, seconds: number, unit: DistUnit): number | null {
  if (distanceM < 50 || seconds <= 0) return null;
  return seconds / (distanceM / UNIT_M[unit]);
}

/** Pace over the last `windowSec` seconds of the route ("current pace"). */
export function currentPaceSec(run: RunData, windowSec = 30): number | null {
  const pts = run.points;
  if (pts.length < 2) return null;
  const end = pts[pts.length - 1];
  let i = pts.length - 2;
  while (i > 0 && end[2] - pts[i][2] < windowSec) i--;
  let d = 0;
  for (let k = i; k < pts.length - 1; k++) d += haversineM({ lat: pts[k][0], lng: pts[k][1] }, { lat: pts[k + 1][0], lng: pts[k + 1][1] });
  const dt = end[2] - pts[i][2];
  if (d < 15 || dt <= 0) return null;
  return dt / (d / UNIT_M[run.unit]);
}

export function fmtPace(sec: number | null): string {
  if (sec === null || !isFinite(sec) || sec > 99 * 60) return '--:--';
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Douglas-Peucker in lat/lng degrees, keeping start and end, to keep saved routes small. */
export function simplify(points: [number, number, number][], maxPoints = 1500): [number, number, number][] {
  if (points.length <= maxPoints) return points;
  let eps = 0.00001;
  let out = points;
  while (out.length > maxPoints && eps < 0.01) {
    out = dp(points, eps);
    eps *= 1.6;
  }
  return out;
}

function dp(pts: [number, number, number][], eps: number): [number, number, number][] {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  let maxD = 0;
  let idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = perp(pts[i], a, b);
    if (d > maxD) {
      maxD = d;
      idx = i;
    }
  }
  if (maxD <= eps) return [a, b];
  return [...dp(pts.slice(0, idx + 1), eps).slice(0, -1), ...dp(pts.slice(idx), eps)];
}

function perp(p: number[], a: number[], b: number[]): number {
  const [x, y] = [p[1], p[0]];
  const [x1, y1, x2, y2] = [a[1], a[0], b[1], b[0]];
  const dx = x2 - x1;
  const dy = y2 - y1;
  const L = dx * dx + dy * dy;
  if (!L) return Math.hypot(x - x1, y - y1);
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / L));
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}
