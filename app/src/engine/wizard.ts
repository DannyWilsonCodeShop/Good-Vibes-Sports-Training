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
  const fresh = s.items.findIndex((it) => isPending(it) && !it.skipped);
  if (fresh !== -1) return fresh;
  return s.items.findIndex(isPending);
}

/** Pending items after the current one, in the order the wizard will show them. */
export function upcoming(s: Session): number[] {
  const cur = currentIndex(s);
  const order = [
    ...s.items.map((_, i) => i).filter((i) => isPending(s.items[i]) && !s.items[i].skipped),
    ...s.items.map((_, i) => i).filter((i) => isPending(s.items[i]) && s.items[i].skipped),
  ];
  return order.filter((i) => i !== cur);
}

export function setsLeft(s: Session): number {
  return s.items.reduce((n, it) => n + (isPending(it) ? it.targetSets - it.sets.length : 0), 0);
}

export function totalSets(s: Session): number {
  return s.items.reduce((n, it) => n + it.targetSets, 0);
}

function stintSec(s: Session, now: number): number {
  if (!s.timer) return 0;
  return Math.min(STINT_CAP_SEC, Math.max(0, (now - s.timer.since) / 1000));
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

export function skip(s: Session, now: number): Session {
  const idx = currentIndex(s);
  if (idx === -1) return s;
  return step(s, now, (items, draft) => {
    if (items[idx].skipped) items[idx].dropped = true;
    else items[idx].skipped = true;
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
  const closed = step(s, now, () => {});
  return {
    ...closed,
    timer: undefined,
    focus: undefined,
    finishedAt: new Date(now).toISOString(),
    durationSec: Math.round((now - Date.parse(s.startedAt)) / 1000),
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
