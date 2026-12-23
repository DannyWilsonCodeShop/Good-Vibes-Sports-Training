import { convert } from './session';
import type { BodyWeight } from './types';
import type { Unit } from './weightEngine';

const DAY = 86400_000;
const dayMs = (iso: string) => Date.parse(`${iso}T12:00:00Z`); // UTC so DST shifts can't change day spans

/** True when no body-weight entry falls within the 7 days ending on `today` (YYYY-MM-DD). */
export function needsWeighIn(entries: BodyWeight[], today: string): boolean {
  const t = dayMs(today);
  return !entries.some((e) => {
    const d = t - dayMs(e.date);
    return d >= 0 && d < 7 * DAY;
  });
}

/** Entries oldest first, as points in `unit`. */
export function bodyWeightPoints(entries: BodyWeight[], unit: Unit) {
  return [...entries]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => ({ date: e.date, value: Math.round(convert(e.weight, e.unit, unit) * 10) / 10 }));
}

export const MAX_BODY_WEIGHT: Record<Unit, number> = { lb: 1000, kg: 450 };

export function validBodyWeight(weight: number, unit: Unit, date: string, today: string): boolean {
  return weight > 0 && weight < MAX_BODY_WEIGHT[unit] && /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today;
}
