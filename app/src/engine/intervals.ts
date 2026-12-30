/**
 * Interval runs (Requirement 17): a plan of sprint and rest repeats between an easy warm-up and cool-down,
 * the timeline of its parts, the position at a given time, and the spoken and beep cues. Pure logic.
 */
import type { BeepKind } from '../coach/audio';
import type { Phase } from './coach/types';

export interface IntervalPlan {
  warmupSec: 300;
  sprints: number;
  sprintSec: number;
  restSec: number;
  cooldownSec: 300;
}

export type SegmentKind = 'warmup' | 'sprint' | 'rest' | 'cooldown';

export interface Segment {
  kind: SegmentKind;
  /** 1-based repeat number for sprint and rest, 0 for warm-up and cool-down. */
  index: number;
  sec: number;
}

export interface Position {
  /** Index in the segment list (the last one once done). */
  index: number;
  segment: Segment;
  /** Milliseconds left in the segment, never negative. */
  leftMs: number;
  /** Milliseconds left in the whole run, never negative. */
  totalLeftMs: number;
  done: boolean;
}

export interface Cue {
  /** Milliseconds from the start of the run. */
  atMs: number;
  say: string;
  beep: BeepKind;
  /** `start` of a part, or the 3-2-1 `count` at the end of a sprint or rest. */
  type: 'start' | 'count';
  /** Index of the segment the cue belongs to. */
  segment: number;
}

export const MIN_SPRINTS = 4;
const WARMUP_SEC = 300 as const;
const COOLDOWN_SEC = 300 as const;

export function defaultIntervalPlan(): IntervalPlan {
  return { warmupSec: WARMUP_SEC, sprints: 6, sprintSec: 30, restSec: 90, cooldownSec: COOLDOWN_SEC };
}

/** Total seconds of a plan: warm-up, sprints, rests (none after the last sprint) and cool-down. */
export function planSec(p: IntervalPlan): number {
  return p.warmupSec + p.sprints * p.sprintSec + Math.max(0, p.sprints - 1) * p.restSec + p.cooldownSec;
}

/**
 * The plan for a program week. `weekInPhase` is 1-based within the phase and `phaseWeeks` the number of weeks
 * in that phase. Phases other than Build and Peak use the first Build week.
 */
export function intervalPlanFor(phase: Phase, weekInPhase: number, phaseWeeks: number, minutes: number): IntervalPlan {
  const w = Math.max(1, Math.floor(weekInPhase));
  let sprints = 6;
  let sprintSec = 30;
  let restSec = 90;
  if (phase === 'build') {
    sprints = Math.min(8, 6 + Math.floor((w - 1) / 2));
  } else if (phase === 'peak') {
    sprintSec = 45;
    if (w <= Math.ceil(Math.max(1, phaseWeeks) / 2)) {
      sprints = 6;
    } else {
      sprints = 8;
      restSec = 75;
    }
  }
  const plan: IntervalPlan = { warmupSec: WARMUP_SEC, sprints, sprintSec, restSec, cooldownSec: COOLDOWN_SEC };
  while (plan.sprints > MIN_SPRINTS && planSec(plan) > minutes * 60) plan.sprints -= 1;
  return plan;
}

export function segments(plan: IntervalPlan): Segment[] {
  const out: Segment[] = [{ kind: 'warmup', index: 0, sec: plan.warmupSec }];
  for (let i = 1; i <= plan.sprints; i++) {
    out.push({ kind: 'sprint', index: i, sec: plan.sprintSec });
    if (i < plan.sprints) out.push({ kind: 'rest', index: i, sec: plan.restSec });
  }
  out.push({ kind: 'cooldown', index: 0, sec: plan.cooldownSec });
  return out;
}

export function totalMs(segs: Segment[]): number {
  return segs.reduce((n, s) => n + s.sec * 1000, 0);
}

export function positionAt(segs: Segment[], elapsedMs: number): Position {
  const total = totalMs(segs);
  const t = Math.max(0, Number.isFinite(elapsedMs) ? elapsedMs : 0);
  let start = 0;
  for (let i = 0; i < segs.length; i++) {
    const end = start + segs[i].sec * 1000;
    if (t < end) return { index: i, segment: segs[i], leftMs: end - t, totalLeftMs: Math.max(0, total - t), done: false };
    start = end;
  }
  const last = segs.length - 1;
  return { index: last, segment: segs[last], leftMs: 0, totalLeftMs: 0, done: true };
}

/** Sprints finished at `elapsedMs` (a sprint counts once its time is over). */
export function completedSprints(segs: Segment[], elapsedMs: number): number {
  let start = 0;
  let n = 0;
  for (const s of segs) {
    start += s.sec * 1000;
    if (s.kind === 'sprint' && start <= elapsedMs) n += 1;
  }
  return n;
}

/** The interval data saved on a finished run: the plan and sprints completed; the active-run `skipMs` is dropped. */
export function finishedIntervals(iv: { plan: IntervalPlan; skipMs?: number }, runElapsedSec: number): { plan: IntervalPlan; completedSprints: number } {
  return { plan: iv.plan, completedSprints: completedSprints(segments(iv.plan), runElapsedSec * 1000 + (iv.skipMs ?? 0)) };
}

const SAY: Record<SegmentKind, string> = {
  warmup: 'Warm up, easy pace',
  sprint: 'Sprint',
  rest: 'Rest, walk or jog easy',
  cooldown: 'Cool down, easy pace',
};
const BEEP: Record<SegmentKind, BeepKind> = { warmup: 'tick', sprint: 'go', rest: 'done', cooldown: 'done' };

export const sayFor = (kind: SegmentKind): string => SAY[kind];

/** The cues of a run in time order: a spoken line and beep at each part start, 3-2-1 at the end of sprints and rests. */
export function cuesFor(segs: Segment[]): Cue[] {
  const out: Cue[] = [];
  let start = 0;
  segs.forEach((s, i) => {
    const end = start + s.sec * 1000;
    out.push({ atMs: start, say: SAY[s.kind], beep: BEEP[s.kind], type: 'start', segment: i });
    if ((s.kind === 'sprint' || s.kind === 'rest') && s.sec > 3) {
      for (const n of [3, 2, 1]) out.push({ atMs: end - n * 1000, say: String(n), beep: 'tick', type: 'count', segment: i });
    }
    start = end;
  });
  return out.sort((a, b) => a.atMs - b.atMs);
}

/** Cues with `from < atMs <= to`: what to play when the clock moves from `from` to `to`. */
export function cuesBetween(cues: Cue[], from: number, to: number): Cue[] {
  return cues.filter((c) => c.atMs > from && c.atMs <= to);
}

export const minLabel = (sec: number): string => {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (!m) return `${s} sec`;
  return s ? `${m} min ${s} sec` : `${m} min`;
};
