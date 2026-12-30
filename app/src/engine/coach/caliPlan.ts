/**
 * Planned Calisthenics drills (Requirement 15). Pure and deterministic: the drills are computed from the Program's
 * weeks, the profile and today's date, never stored, so Programs made earlier get them too and a missed workout's
 * drill carries over by construction.
 */
import type { DrillId } from '../../data/calisthenics';
import { dateOf } from './adapt';
import { addDays } from './program';
import { allowedTypes } from './rules';
import type { CoachProfile, Phase, PlannedWorkout, ProgramWeek } from './types';
export type ConditioningId = 'cd1' | 'cd2' | 'cd3';
export interface CaliPlan {
  /** Preparation first, the Conditioning Drill, then any running drills, Recovery last (or Preparation, Hip Stability, Recovery when easy). */
  drills: DrillId[];
  conditioning: ConditioningId | null;
  runDrills: boolean;
  easy: boolean;
}
const EASY_DRILLS: DrillId[] = ['prep', 'hsd', 'recovery'];
/** The Conditioning Drill order of a phase for these goals (Requirements 15.2 to 15.4). */
export function phaseOrder(phase: Phase, profile: CoachProfile): ConditioningId[] {
  if (phase === 'foundation') return ['cd1', 'cd2'];
  if (phase === 'peak') {
    const g = profile.goals;
    const endurance = g.includes('run') || g.includes('sport');
    const lifting = g.includes('strength') || g.includes('muscle');
    if (endurance && !lifting) return ['cd3', 'cd1', 'cd3', 'cd2'];
    if (lifting && !endurance) return ['cd1', 'cd2'];
  }
  return ['cd1', 'cd2', 'cd3'];
}
function isCali(it: PlannedWorkout): boolean {
  return it.kind === 'workout' && it.type === 'calisthenics';
}
/** The planned drills of every Calisthenics workout in the weeks, by item id. */
export function planCaliDrills(weeks: ProgramWeek[], profile: CoachProfile, today: string): Map<string, CaliPlan> {
  const out = new Map<string, CaliPlan>();
  const sorted = weeks.slice().sort((a, b) => a.weekStart.localeCompare(b.weekStart) || a.n - b.n);
  // Dates that limit the drills: the day before a test, the day after Plyometrics or Basketball.
  const testDates = new Set<string>();
  const afterHard = new Set<string>();
  for (const w of sorted) {
    for (const it of w.items) {
      const date = dateOf(w.weekStart, it.day);
      if (it.kind === 'test') testDates.add(date);
      else if (it.kind === 'workout' && (it.type === 'jump' || it.type === 'hoops')) afterHard.add(addDays(date, 1));
    }
  }
  const canRun = allowedTypes(profile).includes('run');
  const goalsRun = profile.goals.includes('run') || profile.goals.includes('sport');
  let phase: Phase | null = null;
  let order: ConditioningId[] = [];
  let ptr = 0;
  for (const w of sorted) {
    if (w.phase !== phase) {
      phase = w.phase;
      order = phaseOrder(w.phase, profile);
      ptr = 0;
    }
    const weekHasRun = w.items.some((i) => i.kind === 'workout' && i.type === 'run');
    const items = w.items.filter(isCali).sort((a, b) => a.day - b.day || a.id.localeCompare(b.id));
    for (const it of items) {
      const date = dateOf(w.weekStart, it.day);
      const easy = it.variant === 'short' || w.phase === 'taper' || w.phase === 'test';
      if (easy) {
        out.set(it.id, { drills: EASY_DRILLS.slice(), conditioning: null, runDrills: false, easy: true });
        continue;
      }
      if (ptr >= order.length) {
        order = phaseOrder(w.phase, profile);
        ptr = 0;
      }
      // Past workouts that were not done are skipped: they show what is due but do not move the rotation.
      const counts = !!it.done || date >= today;
      let cd = order[ptr];
      let advance = counts;
      if (cd === 'cd3' && (testDates.has(addDays(date, 1)) || afterHard.has(date))) {
        const j = order.findIndex((c, k) => k > ptr && c !== 'cd3');
        if (j >= 0) {
          cd = order[j];
          if (counts) {
            order = order.slice();
            order[j] = 'cd3';
            order[ptr] = cd;
          }
        } else {
          cd = 'cd1';
          advance = false;
        }
      }
      if (advance) ptr += 1;
      const runDrills =
        canRun && !testDates.has(addDays(date, 1)) && ((w.phase === 'build' && weekHasRun) || (w.phase === 'peak' && goalsRun));
      out.set(it.id, {
        drills: runDrills ? ['prep', cd, 'hsd', 'mmd1', 'mmd2', 'recovery'] : ['prep', cd, 'recovery'],
        conditioning: cd,
        runDrills,
        easy: false,
      });
    }
  }
  return out;
}
/** What the screens show under "Calisthenics". */
export function caliPlanLabel(plan: CaliPlan): string {
  if (plan.easy || !plan.conditioning) return 'Easy: hip and stretch';
  const base = `Conditioning Drill ${plan.conditioning.slice(2)}`;
  return plan.runDrills ? `${base} + running drills` : base;
}
