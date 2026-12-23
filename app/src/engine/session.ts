import { nextSlot, prescription, weekDays } from '../data/plyometrics';
import { HOOPS_SECTIONS } from '../data/basketball';
import { COOLDOWN, DEFAULT_SETS, EXERCISE_BY_ID, WARMUP, type DayPlan } from '../data/exercises';
import type { Session, SessionItem } from './types';
import {
  GOALS,
  classify,
  estimateOneRepMax,
  isPersonalRecord,
  nextBaselineSet,
  nextSessionStart,
  nextSet,
  roundToStep,
  weightForReps,
  type GoalId,
  type Recommendation,
  type SetResult,
  type Unit,
} from './weightEngine';

const LB_PER_KG = 2.20462;

export function convert(weight: number, from: Unit, to: Unit): number {
  if (from === to) return weight;
  return from === 'lb' ? weight / LB_PER_KG : weight * LB_PER_KG;
}

const byNewest = (a: Session, b: Session) => b.startedAt.localeCompare(a.startedAt);

/** Finished strength sessions, newest first, that logged sets for the exercise. */
export function strengthHistory(history: Session[], key: string): { session: Session; item: SessionItem }[] {
  return history
    .filter((s) => s.type === 'strength' && s.finishedAt)
    .sort(byNewest)
    .flatMap((session) => {
      const item = session.items.find((i) => i.key === key && i.sets.length > 0);
      return item ? [{ session, item }] : [];
    });
}

export interface StartPlan {
  /** Suggested first-set weight, or null when the lifter should pick a starting weight. */
  weight: number | null;
  baseline: boolean;
  reason: string;
}

/**
 * Where an exercise starts today for a goal (video rules):
 * - History at this goal: last session's working weight.
 * - Only history at another goal: estimate from that session's best set, as a baseline.
 * - No history: baseline, lifter picks a weight.
 */
export function startFor(history: Session[], key: string, goal: GoalId, unit: Unit): StartPlan {
  const range = GOALS[goal].range;
  const all = strengthHistory(history, key);
  const same = all.find((x) => x.session.goal === goal);
  if (same) {
    const sets = same.item.sets.map((s) => ({ weight: convert(s.weight, same.session.unit ?? unit, unit), reps: s.reps }));
    const start = nextSessionStart(sets, range, unit);
    if (start !== null) {
      const hadWorking = sets.some((s) => classify(s.reps, range) === 'stay');
      return {
        weight: roundToStep(start, unit),
        baseline: !hadWorking && !!same.item.baseline,
        reason: hadWorking ? 'Your last working weight' : 'Adjusted from last time',
      };
    }
  }
  const other = all[0];
  if (other) {
    const best = other.item.sets.reduce((a, b) =>
      estimateOneRepMax(a.weight, a.reps) >= estimateOneRepMax(b.weight, b.reps) ? a : b,
    );
    const target = Math.round((range.min + range.max) / 2);
    const e1rm = estimateOneRepMax(convert(best.weight, other.session.unit ?? unit, unit), best.reps);
    return {
      weight: roundToStep(weightForReps(e1rm, target), unit),
      baseline: true,
      reason: `Estimated from your ${GOALS[other.session.goal ?? 'strength'].label} sets`,
    };
  }
  return { weight: null, baseline: true, reason: 'Baseline: enter a starting weight' };
}

export function recommendAfter(last: SetResult, goal: GoalId, unit: Unit, baseline: boolean): Recommendation {
  const range = GOALS[goal].range;
  return baseline ? nextBaselineSet(last, range, unit) : nextSet(last, range, unit);
}

/** Best previous set for an exercise across finished strength sessions, in the given unit. */
export function bestSet(history: Session[], key: string, unit: Unit): SetResult | null {
  let best: SetResult | null = null;
  for (const { session, item } of strengthHistory(history, key)) {
    for (const s of item.sets) {
      const set = { weight: convert(s.weight, session.unit ?? unit, unit), reps: s.reps };
      if (isPersonalRecord(best, set)) best = set;
    }
  }
  return best;
}

/** Suggested weight for the current set of a weighted strength item (null = lifter picks). */
export function suggestedWeight(history: Session[], session: Session, idx: number): { weight: number | null; inBaseline: boolean } {
  const it = session.items[idx];
  if (!it || session.type !== 'strength' || it.tracking !== 'weighted') return { weight: null, inBaseline: false };
  const goal = session.goal ?? 'strength';
  const unit = session.unit ?? 'lb';
  const range = GOALS[goal].range;
  const inBaseline = !!it.baseline && !it.sets.some((s) => classify(s.reps, range) === 'stay');
  const last = it.sets[it.sets.length - 1];
  if (last) return { weight: recommendAfter(last, goal, unit, inBaseline).weight, inBaseline };
  return { weight: startFor(history, it.key, goal, unit).weight, inBaseline };
}

export const WARMUP_FRACTION = 0.5;
export const WARMUP_REPS = 10;

/** Light warm-up weight: about half the working weight, rounded to the plate step (null = lifter picks). */
export function warmupWeight(working: number | null, unit: Unit): number | null {
  if (!working) return null;
  return roundToStep(working * WARMUP_FRACTION, unit);
}

/**
 * Heaviest weight that landed inside the rep range for this exercise and goal in finished workouts
 * (null = no baseline yet). Used for the level-up celebration.
 */
export function bestWorkingWeight(history: Session[], key: string, goal: GoalId, unit: Unit): number | null {
  const range = GOALS[goal].range;
  let best: number | null = null;
  for (const { session, item } of strengthHistory(history, key)) {
    if ((session.goal ?? 'strength') !== goal) continue;
    for (const s of item.sets) {
      if (classify(s.reps, range) !== 'stay') continue;
      const w = convert(s.weight, session.unit ?? unit, unit);
      if (best === null || w > best) best = w;
    }
  }
  return best === null ? null : Math.round(best * 10) / 10;
}

/** Level up: a set in range at a weight heavier than the best working weight before this workout. */
export function levelUpFor(prevBest: number | null, set: SetResult, goal: GoalId): { from: number; to: number } | null {
  if (prevBest === null) return null;
  if (classify(set.reps, GOALS[goal].range) !== 'stay') return null;
  return set.weight > prevBest ? { from: prevBest, to: set.weight } : null;
}

// ---------------------------------------------------------------- builders

const check = (key: string, name: string, group: string, detail?: string): SessionItem => ({
  key,
  name,
  group,
  detail,
  tracking: 'check',
  targetSets: 1,
  sets: [],
  activeSec: 0,
});

export function buildStrength(opts: {
  id: string;
  plan: DayPlan;
  goal: GoalId;
  unit: Unit;
  history: Session[];
  now: Date;
}): Session {
  const { plan, goal, unit, history } = opts;
  const items: SessionItem[] = [
    ...WARMUP.map((w, i) => check(w.art ?? `warmup-${i}`, w.name, 'Warm up', w.detail)),
    ...plan.groups.flatMap((g) =>
      g.exerciseIds.flatMap((key): SessionItem[] => {
        const ex = EXERCISE_BY_ID[key];
        if (!ex) return [];
        const weighted = ex.tracking === 'weighted';
        return [
          {
            key,
            name: ex.name,
            group: g.name,
            tracking: ex.tracking,
            targetSets: DEFAULT_SETS,
            baseline: weighted ? startFor(history, key, goal, unit).baseline : undefined,
            sets: [],
            activeSec: 0,
          },
        ];
      }),
    ),
    ...COOLDOWN.map((c, i) => check(c.art ?? `cooldown-${i}`, c.name, 'Cool down', c.detail)),
  ];
  return {
    id: opts.id,
    type: 'strength',
    title: plan.name,
    dayId: plan.id,
    goal,
    unit,
    startedAt: opts.now.toISOString(),
    items,
  };
}

/** Days done per week in the current plyometric program run. */
export function jumpProgress(history: Session[], run: number): Record<number, number> {
  const done: Record<number, number> = {};
  for (const s of history) {
    if (s.type === 'jump' && s.finishedAt && (s.run ?? 1) === run && s.week) done[s.week] = (done[s.week] ?? 0) + 1;
  }
  return done;
}

export function buildJump(opts: { id: string; history: Session[]; run: number; now: Date }): Session | null {
  const slot = nextSlot(jumpProgress(opts.history, opts.run));
  if (!slot) return null;
  const items: SessionItem[] = prescription(slot.week, slot.dayIndex).map(({ exercise, sets, reps }) => ({
    key: exercise.key,
    name: exercise.name,
    group: `Week ${slot.week}`,
    tracking: 'reps',
    targetSets: sets,
    targetReps: reps,
    detail: exercise.how,
    sets: [],
    activeSec: 0,
  }));
  return {
    id: opts.id,
    type: 'jump',
    title: `Plyometrics · Week ${slot.week}`,
    run: opts.run,
    week: slot.week,
    dayIndex: slot.dayIndex,
    dayName: slot.dayName,
    startedAt: opts.now.toISOString(),
    items,
  };
}

export function jumpDayLabel(week: number, dayIndex: number): string {
  const days = weekDays(week);
  return `${days[dayIndex] ?? ''} · Day ${dayIndex + 1} of ${days.length}`;
}

export function buildHoops(opts: { id: string; now: Date }): Session {
  const items: SessionItem[] = HOOPS_SECTIONS.flatMap((section) =>
    section.drills.map((d) => ({
      key: `${section.key}/${d.key}`,
      name: d.name,
      group: section.name,
      tracking: d.log === 'seconds' ? ('seconds' as const) : d.log === 'count' ? ('count' as const) : ('check' as const),
      targetSets: d.sets ?? 1,
      detail: d.detail,
      sets: [],
      activeSec: 0,
    })),
  );
  return { id: opts.id, type: 'hoops', title: 'Skill development drills', startedAt: opts.now.toISOString(), items };
}
