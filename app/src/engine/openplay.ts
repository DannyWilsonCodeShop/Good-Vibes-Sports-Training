/** Basketball open play: a wall-clock timer with breaks. All functions are pure. */
import type { Session } from './types';

export interface OpenPlayBreak {
  start: number;
  end?: number;
}

export interface OpenPlay {
  startedAt: number;
  breaks: OpenPlayBreak[];
  endedAt?: number;
  focus?: string;
  notes?: string;
}

export const OPEN_PLAY_FOCUS_MAX = 200;
export const OPEN_PLAY_NOTES_MAX = 1000;

export function startOpenPlay(now: number, focus?: string): OpenPlay {
  const op: OpenPlay = { startedAt: now, breaks: [] };
  if (focus) op.focus = focus.slice(0, OPEN_PLAY_FOCUS_MAX);
  return op;
}

export function onBreak(op: OpenPlay): boolean {
  const last = op.breaks[op.breaks.length - 1];
  return !!last && last.end === undefined;
}

export function startBreak(op: OpenPlay, now: number): OpenPlay {
  if (op.endedAt !== undefined || onBreak(op)) return op;
  return { ...op, breaks: [...op.breaks, { start: now }] };
}

export function endBreak(op: OpenPlay, now: number): OpenPlay {
  if (!onBreak(op)) return op;
  const breaks = op.breaks.slice();
  breaks[breaks.length - 1] = { ...breaks[breaks.length - 1], end: now };
  return { ...op, breaks };
}

export function finish(op: OpenPlay, now: number, notes?: string): OpenPlay {
  if (op.endedAt !== undefined) return op;
  const closed = endBreak(op, now);
  const out: OpenPlay = { ...closed, endedAt: now };
  if (notes) out.notes = notes.slice(0, OPEN_PLAY_NOTES_MAX);
  return out;
}

/** Total break time, an open break counting up to endedAt ?? now. */
export function breakMs(op: OpenPlay, now: number): number {
  const stop = op.endedAt ?? now;
  let sum = 0;
  for (const b of op.breaks) sum += Math.max(0, (b.end ?? stop) - b.start);
  return sum;
}

export function playMs(op: OpenPlay, now: number): number {
  const stop = op.endedAt ?? now;
  return Math.max(0, stop - op.startedAt - breakMs(op, now));
}

/** A basketball session in open-play mode: no checklist items. */
export function newOpenPlaySession(opts: { id: string; now: Date; focus?: string }): Session {
  return {
    id: opts.id,
    type: 'hoops',
    mode: 'openplay',
    title: 'Open Play',
    startedAt: opts.now.toISOString(),
    items: [],
    openPlay: startOpenPlay(opts.now.getTime(), opts.focus),
  };
}

/** Finish an open-play session; durationSec is the play time (breaks excluded). */
export function finishOpenPlaySession(s: Session, now: Date, notes?: string): Session {
  if (!s.openPlay) return s;
  const openPlay = finish(s.openPlay, now.getTime(), notes);
  return {
    ...s,
    openPlay,
    finishedAt: now.toISOString(),
    durationSec: Math.round(playMs(openPlay, now.getTime()) / 1000),
  };
}
