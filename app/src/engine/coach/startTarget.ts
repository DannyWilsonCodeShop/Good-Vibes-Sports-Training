/**
 * What "Start" does for a Planned_Workout (Requirement 14): a pure mapping from the planned type and variant to the
 * session or setup screen to open. The App turns the result into a started session or a screen.
 */
import type { DrillId } from '../../data/calisthenics';
import type { CaliPlan } from './caliPlan';
import { defaultIntervalPlan, intervalPlanFor, type IntervalPlan } from '../intervals';
import type { Phase, PlannedWorkout } from './types';

export type StartTarget =
  /** Start a yoga flow right away. */
  | { kind: 'yoga'; flow: 'short' | 'full' }
  /** Skill development drills start right away. */
  | { kind: 'hoops'; mode: 'drills' }
  /** Open play opens its optional focus question. */
  | { kind: 'hoops'; mode: 'open' }
  /** Start the planned Calisthenics drills right away. */
  | { kind: 'calisthenics'; drills: DrillId[] }
  /** Open the run start screen. */
  | { kind: 'run'; speed: false }
  /** The `speed` variant opens the interval run start screen with its plan. */
  | { kind: 'run'; speed: true; intervals: IntervalPlan }
  /** Open Strength on the planned day (`day` is the plan day name, when known). */
  | { kind: 'strength'; day?: string }
  /** Open Plyometrics on its next program day. */
  | { kind: 'jump' };

/** What the caller knows about the user: the name of the next Strength plan day. */
export interface StartState {
  strengthDay?: string;
  /** The planned drills of this item (from planCaliDrills). */
  cali?: CaliPlan;
  /** The item's program week: its phase, its 1-based place in that phase and the phase length in weeks. */
  intervalWeek?: { phase: Phase; weekInPhase: number; phaseWeeks: number };
}

/** The start target of a workout item, or null when it has no type (tests and check-ins). */
export function startTarget(item: PlannedWorkout, state: StartState = {}): StartTarget | null {
  if (item.kind !== 'workout' || !item.type) return null;
  switch (item.type) {
    case 'yoga':
      return { kind: 'yoga', flow: item.variant === 'full' ? 'full' : 'short' };
    case 'hoops':
      return item.variant === 'open' ? { kind: 'hoops', mode: 'open' } : { kind: 'hoops', mode: 'drills' };
    case 'calisthenics':
      return { kind: 'calisthenics', drills: state.cali ? state.cali.drills : ['prep', 'cd1', 'recovery'] };
    case 'run':
      if (item.variant !== 'speed') return { kind: 'run', speed: false };
      return {
        kind: 'run',
        speed: true,
        intervals: state.intervalWeek
          ? intervalPlanFor(state.intervalWeek.phase, state.intervalWeek.weekInPhase, state.intervalWeek.phaseWeeks, item.minutes)
          : defaultIntervalPlan(),
      };
    case 'strength':
      return state.strengthDay ? { kind: 'strength', day: state.strengthDay } : { kind: 'strength' };
    case 'jump':
      return { kind: 'jump' };
    default:
      return null;
  }
}
