/**
 * Pause for guided workouts. Pure: every function takes the time it needs.
 * While paused, `session.paused.at` is the moment it stopped. Resume moves every running clock
 * (item stint, break end) forward by the paused time, so nothing counts the pause and a break keeps what was left.
 */
import { STRETCH_BY_KEY } from '../data/exercises';
import type { Session } from './types';
import { currentIndex } from './wizard';

export const isPaused = (s: Session) => s.paused !== undefined;

/** The time every clock should read: frozen at the pause moment while paused. */
export const effectiveNow = (s: Session, now: number) => (s.paused ? Math.min(now, s.paused.at) : now);

/** Total paused ms so far, including a pause in progress. */
export function pausedTotalMs(s: Session, now: number): number {
  return (s.pausedMs ?? 0) + (s.paused ? Math.max(0, now - s.paused.at) : 0);
}

export function pauseSession(s: Session, now: number): Session {
  return s.paused ? s : { ...s, paused: { at: now } };
}

export function resumeSession(s: Session, now: number): Session {
  if (!s.paused) return s;
  const gap = Math.max(0, now - s.paused.at);
  const { paused: _paused, ...rest } = s;
  return {
    ...rest,
    pausedMs: (s.pausedMs ?? 0) + gap,
    timer: s.timer ? { ...s.timer, since: s.timer.since + gap } : undefined,
    rest: s.rest ? { ...s.rest, until: s.rest.until + gap } : undefined,
  };
}

/** Whole seconds left in the break at `now` (frozen while paused). */
export function restLeftSec(s: Session, now: number): number {
  return s.rest ? Math.max(0, Math.ceil((s.rest.until - effectiveNow(s, now)) / 1000)) : 0;
}

/**
 * "Ready for the stretches?": the warm-up run is done and the current item is the first stretch,
 * and the user has not tapped Start stretches yet.
 */
export function needsStretchGate(s: Session): boolean {
  if (s.stretchStarted) return false;
  const idx = currentIndex(s);
  const it = s.items[idx];
  if (!it || it.sets.length > 0 || it.key.includes('~') || !STRETCH_BY_KEY[it.key]) return false;
  const prev = s.items[idx - 1];
  return !!prev && prev.key === 'warmup-run' && prev.sets.length > 0;
}
