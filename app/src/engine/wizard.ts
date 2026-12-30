/**
 * The workout wizard: one item at a time, in plan order.
 * - "Skip for now" moves an item to the end. Skipping it again there drops it for this workout.
 * - "Do now" (from the list) jumps to any unfinished item.
 * - Time is tracked per item: while an item is on screen its clock runs. A single stretch is
 *   capped so a phone left on the bench overnight does not count as hours.
 */
import type { LoggedSet, Session, SessionItem } from './types';

export const STINT_CAP_SEC = 30 * 60;

export const isComplete = (it: SessionItem) => it.sets.length >= it.targetSets;
export const isPending = (it: SessionItem) => !isComplete(it) && !it.dropped;

export function currentIndex(s: Session): number {
  if (s.focus !== undefined && s.items[s.focus] && isPending(s.items[s.focus])) return s.focus;
  return queue(s)[0] ?? -1;
}

/** Every pending item in show order: not-skipped in plan order, then skipped in the order they were skipped. */
export function queue(s: Session): number[] {
  const idx = s.items.map((_, i) => i).filter((i) => isPending(s.items[i]));
  const fresh = idx.filter((i) => !s.items[i].skipped);
  const skipped = idx
    .filter((i) => s.items[i].skipped)
    .sort((a, b) => (s.items[a].skippedAt ?? a) - (s.items[b].skippedAt ?? b) || a - b);
  return [...fresh, ...skipped];
}

/** Pending items after the current one, in the order the wizard will show them. */
export function upcoming(s: Session): number[] {
  const cur = currentIndex(s);
  return queue(s).filter((i) => i !== cur);
}

export function setsLeft(s: Session): number {
  return s.items.reduce((n, it) => n + (isPending(it) ? it.targetSets - it.sets.length : 0), 0);
}

export function totalSets(s: Session): number {
  return s.items.reduce((n, it) => n + it.targetSets, 0);
}

function stintSec(s: Session, now: number): number {
  if (!s.timer) return 0;
  const t = s.paused ? Math.min(now, s.paused.at) : now; // frozen while paused
  return Math.min(STINT_CAP_SEC, Math.max(0, (t - s.timer.since) / 1000));
}

/** Seconds on an item including the running clock. */
export function liveActiveSec(s: Session, idx: number, now: number): number {
  const base = s.items[idx]?.activeSec ?? 0;
  return s.timer?.idx === idx ? base + stintSec(s, now) : base;
}

/** Close the running stint, apply a change, then start a stint on whatever is current. */
function step(s: Session, now: number, change: (items: SessionItem[], draft: Session) => void): Session {
  const items = s.items.map((it) => ({ ...it, sets: [...it.sets] }));
  if (s.timer && items[s.timer.idx]) {
    items[s.timer.idx].activeSec = Math.round(items[s.timer.idx].activeSec + stintSec(s, now));
  }
  const draft: Session = { ...s, items, timer: undefined };
  change(items, draft);
  if (draft.focus !== undefined && !isPending(items[draft.focus])) draft.focus = undefined;
  const idx = currentIndex(draft);
  if (idx !== -1) {
    if (!items[idx].startedAt) items[idx].startedAt = new Date(now).toISOString();
    draft.timer = { idx, since: now };
  }
  return draft;
}

/** Start (or resume) the clock on the current item. */
export function begin(s: Session, now: number): Session {
  return step(s, now, () => {});
}

export function logSet(s: Session, set: Omit<LoggedSet, 'at'>, now: number): Session {
  const idx = currentIndex(s);
  if (idx === -1) return s;
  return step(s, now, (items) => {
    const it = items[idx];
    it.sets.push({ ...set, at: new Date(now).toISOString() });
    if (isComplete(it)) it.endedAt = new Date(now).toISOString();
  });
}

/** A strength item still waiting for its (uncounted) warm-up set. */
export function needsWarmup(s: Session, it: SessionItem | undefined): boolean {
  return !!it && s.type === 'strength' && it.tracking === 'weighted' && it.sets.length === 0 && !it.warmup;
}

/** Log the warm-up set: kept on the item, not in `sets`, so it never affects suggestions or records. */
export function logWarmup(s: Session, set: Omit<LoggedSet, 'at'>, now: number): Session {
  const idx = currentIndex(s);
  if (idx === -1) return s;
  return step(s, now, (items) => {
    items[idx].warmup = { ...set, at: new Date(now).toISOString() };
  });
}

export function skip(s: Session, now: number): Session {
  const idx = currentIndex(s);
  if (idx === -1) return s;
  return step(s, now, (items, draft) => {
    if (items[idx].skipped) items[idx].dropped = true;
    else {
      items[idx].skipped = true;
      items[idx].skippedAt = now;
    }
    draft.focus = undefined;
  });
}

export function doNow(s: Session, idx: number, now: number): Session {
  if (!s.items[idx]) return s;
  return step(s, now, (items, draft) => {
    items[idx].dropped = false;
    draft.focus = idx;
  });
}

/** Remove the most recently logged set in the workout and go back to that item. */
export function undoLastSet(s: Session, now: number): Session {
  let best: { idx: number; at: string } | null = null;
  s.items.forEach((it, idx) => {
    const last = it.sets[it.sets.length - 1];
    if (last && (!best || last.at > best.at)) best = { idx, at: last.at };
  });
  if (!best) return s;
  const { idx } = best;
  return step(s, now, (items, draft) => {
    items[idx].sets.pop();
    items[idx].endedAt = undefined;
    draft.focus = idx;
  });
}

export function finish(s: Session, now: number): Session {
  const pausedMs = (s.pausedMs ?? 0) + (s.paused ? Math.max(0, now - s.paused.at) : 0);
  const closed = step(s, now, () => {});
  return {
    ...closed,
    paused: undefined,
    pausedMs: pausedMs || undefined,
    timer: undefined,
    focus: undefined,
    finishedAt: new Date(now).toISOString(),
    durationSec: Math.round((now - Date.parse(s.startedAt) - pausedMs) / 1000),
  };
}

/** Most recent logged set in the workout, and which item it belongs to. */
export function lastLogged(s: Session): { idx: number; set: LoggedSet } | null {
  let out: { idx: number; set: LoggedSet } | null = null;
  s.items.forEach((it, idx) => {
    const last = it.sets[it.sets.length - 1];
    if (last && (!out || last.at > out.set.at)) out = { idx, set: last };
  });
  return out;
}
