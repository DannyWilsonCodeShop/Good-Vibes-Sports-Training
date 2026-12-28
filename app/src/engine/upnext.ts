/** The week strip on Home. Local dates throughout. */
import type { Session } from './types';
import { weekStart } from './weekly';

function localDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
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
