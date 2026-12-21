/**
 * Weight selection engine, based on the rep-range method in the training videos
 * (transcripts/IMG_1413-1415.txt):
 *
 * - Within a workout: hit the top of the range or more -> add one step (5 lb / 2 kg total);
 *   land inside the range -> stay (that is your working weight);
 *   fall below the bottom -> drop one step.
 * - Next workout: start at the last working weight (a weight you landed inside the range with).
 *   Never start at a weight you hit the top of the range with; you've outgrown it.
 * - Every set should end about one rep short of failure.
 *
 * Baseline day: same rules, but when reps are far outside the range we jump by an
 * estimated-max calculation instead of single steps, so the lifter finds a working
 * weight in a few sets.
 */

export type Unit = 'lb' | 'kg';

export type GoalId = 'strength' | 'strengthEndurance' | 'endurance';

export interface RepRange {
  min: number;
  max: number;
}

export const GOALS: Record<GoalId, { label: string; range: RepRange }> = {
  strength: { label: 'Strength', range: { min: 6, max: 8 } },
  strengthEndurance: { label: 'Strength & Endurance', range: { min: 8, max: 10 } },
  endurance: { label: 'Endurance', range: { min: 10, max: 12 } },
};

/** Total weight change per adjustment (2.5 lb or ~1 kg per side of a barbell). */
export const STEP: Record<Unit, number> = { lb: 5, kg: 2 };

export type Action = 'increase' | 'stay' | 'decrease';

export interface SetResult {
  weight: number;
  reps: number;
}

export interface Recommendation {
  action: Action;
  weight: number;
  /** True when this weight is inside the range and counts as the working weight. */
  isWorkingWeight: boolean;
  message: string;
}

export function roundToStep(weight: number, unit: Unit): number {
  const step = STEP[unit];
  return Math.max(step, Math.round(weight / step) * step);
}

/** Epley estimate of a one-rep max. */
export function estimateOneRepMax(weight: number, reps: number): number {
  return weight * (1 + reps / 30);
}

/** Weight expected to allow `reps` reps, from an estimated one-rep max (inverse Epley). */
export function weightForReps(oneRepMax: number, reps: number): number {
  return oneRepMax / (1 + reps / 30);
}

/** Classify a set against the range. Reps at or above the top count as "top of range". */
export function classify(reps: number, range: RepRange): Action {
  if (reps >= range.max) return 'increase';
  if (reps < range.min) return 'decrease';
  return 'stay';
}

/** Recommendation for the next set within a regular workout (single-step rules). */
export function nextSet(last: SetResult, range: RepRange, unit: Unit): Recommendation {
  const step = STEP[unit];
  const action = classify(last.reps, range);
  if (action === 'increase') {
    return {
      action,
      weight: last.weight + step,
      isWorkingWeight: false,
      message: `${last.reps} reps ${last.reps > range.max ? 'is above' : 'hits the top of'} ${range.min}-${range.max}. Add ${step} ${unit}.`,
    };
  }
  if (action === 'decrease') {
    return {
      action,
      weight: Math.max(step, last.weight - step),
      isWorkingWeight: false,
      message: `${last.reps} reps is under ${range.min}. Drop ${step} ${unit}.`,
    };
  }
  return {
    action,
    weight: last.weight,
    isWorkingWeight: true,
    message: `${last.reps} reps is in range. Stay at ${last.weight} ${unit}, this is your working weight.`,
  };
}

/** How many reps outside the range before baseline uses an estimated-max jump instead of a step. */
const BIG_MISS = 3;

/**
 * Recommendation for the next set on baseline day. Small misses use the normal single step;
 * big misses jump toward the weight estimated to land in the middle of the range.
 */
export function nextBaselineSet(last: SetResult, range: RepRange, unit: Unit): Recommendation {
  const normal = nextSet(last, range, unit);
  const farAbove = last.reps >= range.max + BIG_MISS;
  const farBelow = last.reps <= range.min - BIG_MISS;
  if (!farAbove && !farBelow) return normal;

  const target = Math.round((range.min + range.max) / 2);
  let weight = roundToStep(weightForReps(estimateOneRepMax(last.weight, last.reps), target), unit);
  // Always move at least one step in the right direction.
  const step = STEP[unit];
  if (farAbove) weight = Math.max(weight, last.weight + step);
  if (farBelow) weight = Math.max(step, Math.min(weight, last.weight - step));

  return {
    action: farAbove ? 'increase' : 'decrease',
    weight,
    isWorkingWeight: false,
    message: farAbove
      ? `${last.reps} reps is well above ${range.min}-${range.max}. Jump to ${weight} ${unit}.`
      : `${last.reps} reps is well under ${range.min}. Drop to ${weight} ${unit}.`,
  };
}

/**
 * Starting weight for the next workout of an exercise, from the previous session's sets.
 * Uses the heaviest weight that landed inside the range. If no set landed in range,
 * applies the step rule to the last set so the lifter keeps moving toward the range.
 * Returns null when there is no history (a baseline is needed).
 */
export function nextSessionStart(sets: SetResult[], range: RepRange, unit: Unit): number | null {
  if (sets.length === 0) return null;
  const working = sets.filter((s) => classify(s.reps, range) === 'stay');
  if (working.length > 0) return Math.max(...working.map((s) => s.weight));
  return nextSet(sets[sets.length - 1], range, unit).weight;
}

/** True when the session beat the previous best: more weight in range, or more reps at the same weight. */
export function isPersonalRecord(best: SetResult | null, set: SetResult): boolean {
  if (!best) return true;
  return set.weight > best.weight || (set.weight === best.weight && set.reps > best.reps);
}

/** Pounds/kilograms per side of a barbell for a given total and bar weight. */
export function perSide(total: number, bar: number): number {
  return Math.max(0, (total - bar) / 2);
}
