import type { DayId } from '../data/exercises';
import type { OpenPlay } from './openplay';
import type { IntervalPlan } from './intervals';
import type { RunData } from './run';
import type { GoalId, Unit } from './weightEngine';

export type TrainingType = 'strength' | 'jump' | 'hoops' | 'run' | 'calisthenics' | 'yoga';

/** How an item is entered in the wizard. */
export type Tracking = 'weighted' | 'bodyweight' | 'timed' | 'reps' | 'check' | 'seconds' | 'count';

export interface LoggedSet {
  /** Weight in the session unit; 0 when not weighted. */
  weight: number;
  /** Reps, seconds or count, depending on tracking. 1 for check items. */
  reps: number;
  /** When the set was logged (ISO). */
  at: string;
}

/** One exercise (strength / jump) or drill (basketball) inside a workout. */
export interface SessionItem {
  key: string;
  name: string;
  /** Muscle group, or basketball section name. */
  group: string;
  tracking: Tracking;
  targetSets: number;
  /** Prescribed reps per set (jump program). */
  targetReps?: number;
  detail?: string;
  baseline?: boolean;
  sets: LoggedSet[];
  /** Skipped for now: moved to the end of the queue. */
  skipped?: boolean;
  /** When it was first skipped (epoch ms): skipped items return in this order. */
  skippedAt?: number;
  /** Skipped again at the end: not done this workout. */
  dropped?: boolean;
  /** First time it came up, and when its last set was logged. */
  startedAt?: string;
  endedAt?: string;
  /** Seconds spent with this item on screen. */
  activeSec: number;
  /** Light warm-up set before the working sets (strength, weighted). Not counted anywhere else. */
  warmup?: LoggedSet;
  /** Set when a working set landed in range at a heavier weight than any before (after baseline). */
  levelUp?: { from: number; to: number };
}

/** Clock of a running yoga flow. Elapsed = (pausedAt ?? now) - startedAt - pausedMs + skippedMs. */
export interface YogaState {
  kind: 'full' | 'short';
  /** Epoch ms. */
  startedAt: number;
  pausedMs: number;
  /** Epoch ms while paused. */
  pausedAt?: number;
  /** Seconds skipped by "Skip pose", in ms. */
  skippedMs: number;
  /** Step indices skipped with "Skip pose" (missing on older sessions = none). */
  skipped?: number[];
}
export interface Session {
  id: string;
  type: TrainingType;
  title: string;
  startedAt: string;
  finishedAt?: string;
  durationSec?: number;
  items: SessionItem[];
  /** Strength */
  dayId?: DayId;
  goal?: GoalId;
  unit?: Unit;
  /** Plyometrics: program run, week and day index. */
  run?: number;
  week?: number;
  dayIndex?: number;
  dayName?: string;
  /** Wizard state: which item is on screen and since when (epoch ms). Cleared at finish. */
  timer?: { idx: number; since: number };
  /** Item the user chose with "Do now". */
  focus?: number;
  /** Weekly workout goal in effect when this workout was finished. */
  weeklyGoal?: number;
  /** GPS run: route, distance, splits and pauses. */
  runData?: RunData;
  /** Interval run: the plan and sprints completed; `skipMs` is time skipped with Skip part (active run only). */
  intervals?: { plan: IntervalPlan; completedSprints: number; skipMs?: number };
  /** A running break between sets/exercises: ends at `until` (epoch ms). */
  rest?: { until: number; total: number; program?: boolean; setup?: boolean };
  /** Basketball open play (no checklist): timer with breaks. */
  mode?: 'openplay' | 'yoga';
  openPlay?: OpenPlay;
  /** Yoga flow clock (see engine/yoga.ts). */
  yoga?: YogaState;
  /** Wizard workouts: paused since this moment (epoch ms). Saved with the session, so a reopen is still paused. */
  paused?: { at: number };
  /** Total ms spent paused (earlier pauses). Not counted in the workout time. */
  pausedMs?: number;
  /** The user tapped "Start stretches" after the warm-up run. */
  stretchStarted?: boolean;
}

export interface BodyWeight {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  weight: number;
  unit: Unit;
}

export function bodyWeightSk(b: Pick<BodyWeight, 'date' | 'id'>): string {
  return `BODYWT#${b.date}#${b.id}`;
}

export interface JumpHeight {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  inches: number;
}

export function sessionSk(s: Pick<Session, 'startedAt' | 'id'>): string {
  return `SESSION#${s.startedAt}#${s.id}`;
}

export function heightSk(h: Pick<JumpHeight, 'date' | 'id'>): string {
  return `JUMPHT#${h.date}#${h.id}`;
}
