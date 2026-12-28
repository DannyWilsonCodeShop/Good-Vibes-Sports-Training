/**
 * Yoga flow timeline and session clock. Pure: every function takes the time it needs.
 * A step is: move into the pose, hold; for two-sided steps also switch sides, hold again.
 */
import { FULL_FLOW, POSE_BY_KEY, SHORT_FLOW, YOGA_MOVE_SEC, YOGA_SWITCH_SEC, type YogaStep } from '../data/yoga';
import type { Session, SessionItem, YogaState } from './types';

export type YogaKind = 'full' | 'short';
export type YogaPhase = 'move' | 'hold1' | 'switch' | 'hold2' | 'done';

export interface YogaPosition {
  index: number;
  phase: YogaPhase;
  /** Side being held or prepared: 2 during the switch and the second hold. */
  side: 1 | 2;
  /** Whole seconds left in the phase (ceiling). */
  left: number;
  /** Whole seconds left in the flow (ceiling). */
  remaining: number;
}

/** Seconds a step takes: move + hold, plus switch + hold for two-sided steps. */
export function stepSeconds(step: YogaStep): number {
  return YOGA_MOVE_SEC + step.seconds + (step.sides === 2 ? YOGA_SWITCH_SEC + step.seconds : 0);
}

export function flowSeconds(flow: YogaStep[]): number {
  return flow.reduce((sum, st) => sum + stepSeconds(st), 0);
}

export function flowFor(kind: YogaKind): YogaStep[] {
  return kind === 'full' ? FULL_FLOW : SHORT_FLOW;
}

/** Start time (seconds) of step `index`. */
export function stepStart(flow: YogaStep[], index: number): number {
  let t = 0;
  for (let i = 0; i < index && i < flow.length; i++) t += stepSeconds(flow[i]);
  return t;
}

/** Where the flow is `t` seconds after it started. */
export function yogaAt(flow: YogaStep[], t: number): YogaPosition {
  const total = flowSeconds(flow);
  const now = Math.max(0, t);
  if (now >= total) return { index: Math.max(0, flow.length - 1), phase: 'done', side: 1, left: 0, remaining: 0 };
  let start = 0;
  for (let index = 0; index < flow.length; index++) {
    const step = flow[index];
    const end = start + stepSeconds(step);
    if (now < end) {
      const parts: [YogaPhase, number, 1 | 2][] = [
        ['move', YOGA_MOVE_SEC, 1],
        ['hold1', step.seconds, 1],
      ];
      if (step.sides === 2) parts.push(['switch', YOGA_SWITCH_SEC, 2], ['hold2', step.seconds, 2]);
      let from = start;
      for (const [phase, len, side] of parts) {
        if (now < from + len) return { index, phase, side, left: Math.ceil(from + len - now), remaining: Math.ceil(total - now) };
        from += len;
      }
    }
    start = end;
  }
  return { index: Math.max(0, flow.length - 1), phase: 'done', side: 1, left: 0, remaining: 0 };
}

/** Elapsed flow time in ms. It does not move while paused. */
export function elapsedMs(yoga: YogaState, now: number): number {
  return Math.max(0, (yoga.pausedAt ?? now) - yoga.startedAt - yoga.pausedMs + yoga.skippedMs);
}

/** Real time spent in the flow: flow position minus the time jumped over by skipping. */
export function timeSpentMs(yoga: YogaState, now: number): number {
  return Math.max(0, elapsedMs(yoga, now) - yoga.skippedMs);
}
export function pauseYoga(yoga: YogaState, now: number): YogaState {
  return yoga.pausedAt === undefined ? { ...yoga, pausedAt: now } : yoga;
}

export function resumeYoga(yoga: YogaState, now: number): YogaState {
  if (yoga.pausedAt === undefined) return yoga;
  const { pausedAt, ...rest } = yoga;
  return { ...rest, pausedMs: yoga.pausedMs + Math.max(0, now - pausedAt) };
}

/** Jump to the next pose: the rest of the current step is added to the skipped time. */
export function skipPose(yoga: YogaState, flow: YogaStep[], now: number): YogaState {
  const el = elapsedMs(yoga, now);
  const pos = yogaAt(flow, el / 1000);
  if (pos.phase === 'done') return yoga;
  const end = (stepStart(flow, pos.index) + stepSeconds(flow[pos.index])) * 1000;
  const skipped = yoga.skipped ?? [];
  return {
    ...yoga,
    skippedMs: yoga.skippedMs + Math.max(0, end - el),
    skipped: skipped.includes(pos.index) ? skipped : [...skipped, pos.index],
  };
}

/** Poses completed in a finished (or running) yoga session. */
export function yogaPosesDone(session: Session): number {
  return session.items.filter((it) => it.sets.length > 0).length;
}

/** Poses skipped in a yoga session. */
export function yogaPosesSkipped(session: Session): number {
  return session.items.filter((it) => it.skipped).length;
}
export function yogaFlowName(kind: YogaKind): string {
  return kind === 'full' ? 'Full flow' : 'Short flow';
}

const ms = (now: Date | number) => (typeof now === 'number' ? now : now.getTime());

/** A yoga session with one check item per step. */
export function buildYogaSession(kind: YogaKind, id: string, now: Date | number): Session {
  const flow = flowFor(kind);
  const items: SessionItem[] = flow.map((st, i) => ({
    key: `yoga:${i}:${st.pose}`,
    name: POSE_BY_KEY[st.pose]?.name ?? st.pose,
    group: 'Yoga',
    tracking: 'check',
    targetSets: 1,
    detail: st.note,
    sets: [],
    activeSec: 0,
  }));
  const t = ms(now);
  return {
    id,
    type: 'yoga',
    mode: 'yoga',
    title: kind === 'full' ? 'Yoga · Full flow' : 'Yoga · Short flow',
    startedAt: new Date(t).toISOString(),
    items,
    yoga: { kind, startedAt: t, pausedMs: 0, skippedMs: 0 },
  };
}

/** Finish: durationSec is the time spent (skipped time excluded); only reached, unskipped poses are marked done. */
export function finishYogaSession(session: Session, now: Date | number): Session {
  const y = session.yoga;
  if (!y) return session;
  const t = ms(now);
  const pos = yogaAt(flowFor(y.kind), elapsedMs(y, t) / 1000);
  const reached = pos.phase === 'done' ? session.items.length : pos.index;
  const skipped = y.skipped ?? [];
  const at = new Date(t).toISOString();
  return {
    ...session,
    items: session.items.map((it, i) => {
      if (i >= reached || it.sets.length > 0) return it;
      if (skipped.includes(i)) return { ...it, skipped: true };
      return { ...it, sets: [{ weight: 0, reps: 1, at }], endedAt: at };
    }),
    finishedAt: at,
    durationSec: Math.round(timeSpentMs(y, t) / 1000),
  };
}
