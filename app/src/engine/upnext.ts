/** "Up next" suggestion and the week strip on Home. Local dates throughout. */
import type { Session, TrainingType } from './types';
import { weekStart } from './weekly';

const WINDOW_DAYS = 28;

function localDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function typeOf(s: Session): TrainingType {
  return s.mode === 'openplay' ? 'hoops' : s.type;
}

/**
 * The training type with the most finished sessions in the 28 days ending today (inclusive).
 * Ties go to the type whose most recent session is latest. No sessions: strength.
 */
export function upNext(sessions: Session[], now: Date): TrainingType {
  const end = localDay(now);
  end.setDate(end.getDate() + 1); // exclusive upper bound: start of tomorrow
  const start = new Date(end);
  start.setDate(start.getDate() - WINDOW_DAYS);
  const stats = new Map<TrainingType, { count: number; latest: number }>();
  for (const s of sessions) {
    if (!s.finishedAt) continue;
    const t = new Date(s.startedAt);
    const ms = t.getTime();
    if (Number.isNaN(ms) || t < start || ms > now.getTime()) continue;
    const type = typeOf(s);
    const cur = stats.get(type) ?? { count: 0, latest: -Infinity };
    cur.count++;
    cur.latest = Math.max(cur.latest, ms);
    stats.set(type, cur);
  }
  let best: TrainingType = 'strength';
  let bestStat: { count: number; latest: number } | undefined;
  for (const [type, st] of stats) {
    if (!bestStat || st.count > bestStat.count || (st.count === bestStat.count && st.latest > bestStat.latest)) {
      best = type;
      bestStat = st;
    }
  }
  return best;
}

/** Monday..Sunday of the week containing `now`: true when a finished session started that day. */
export function weekDays(sessions: Session[], now: Date): boolean[] {
  const monday = weekStart(now);
  const flags = [false, false, false, false, false, false, false];
  for (const s of sessions) {
    if (!s.finishedAt) continue;
    const t = new Date(s.startedAt);
    if (Number.isNaN(t.getTime())) continue;
    const diff = Math.round((localDay(t).getTime() - monday.getTime()) / 86400000);
    if (diff >= 0 && diff < 7) flags[diff] = true;
  }
  return flags;
}
