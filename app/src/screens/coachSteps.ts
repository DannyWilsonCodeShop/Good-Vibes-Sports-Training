/** Coach conversation step list and navigation (pure, no UI). */
import { addDays } from '../engine/coach/program';

export type CoachStepId =
  | 'welcome'
  | 'name'
  | 'units'
  | 'weight'
  | 'scoring'
  | 'goals'
  | 'experience'
  | 'days'
  | 'reminders'
  | 'length'
  | 'equipment'
  | 'sport'
  | 'avoid'
  | 'adjust'
  | 'weekly'
  | 'program'
  | 'note'
  | 'confirm'
  | 'photos'
  | 'voice'
  | 'health'
  | 'spotify'
  | 'summary';

/** Requirement 1.2 and 2.1 order. */
export const ALL_COACH_STEPS: CoachStepId[] = [
  'welcome',
  'name',
  'units',
  'weight',
  'scoring',
  'goals',
  'experience',
  'days',
  'reminders',
  'length',
  'equipment',
  'sport',
  'avoid',
  'adjust',
  'weekly',
  'program',
  'note',
  'confirm',
  'photos',
  'voice',
  'health',
  'spotify',
  'summary',
];

/** Steps without a Skip button (a name is needed; confirm and summary have their own buttons). */
export const NO_SKIP: ReadonlySet<CoachStepId> = new Set<CoachStepId>(['welcome', 'name', 'confirm', 'summary']);

export interface StepOptions {
  /** iPhone app: Apple Health step shows only there. */
  native: boolean;
  /** Existing user opening "Meet your coach": name, units and the audio/Health/Spotify steps are already set. */
  existing: boolean;
  /** The free-text answer is not empty, so the AI confirmation step is shown. */
  hasNote: boolean;
}

const EXISTING_HIDDEN: ReadonlySet<CoachStepId> = new Set<CoachStepId>(['name', 'units', 'voice', 'health', 'spotify']);

export function visibleCoachSteps(o: StepOptions): CoachStepId[] {
  return ALL_COACH_STEPS.filter((s) => {
    if (s === 'health' && !o.native) return false;
    if (s === 'confirm' && !o.hasNote) return false;
    if (o.existing && EXISTING_HIDDEN.has(s)) return false;
    return true;
  });
}

/** Step after `cur`, or null at the end. An unknown `cur` gives the first step. */
export function nextCoachStep(steps: CoachStepId[], cur: CoachStepId): CoachStepId | null {
  const i = steps.indexOf(cur);
  return i < 0 ? (steps[0] ?? null) : (steps[i + 1] ?? null);
}

/** Step before `cur`, or null at the start. */
export function prevCoachStep(steps: CoachStepId[], cur: CoachStepId): CoachStepId | null {
  const i = steps.indexOf(cur);
  return i > 0 ? steps[i - 1] : null;
}

/**
 * Where to open: the saved step if it is still in the list, else the first step.
 * The confirmation step needs an AI result that is not saved, so it resumes at the free-text step.
 */
export function resumeCoachStep(steps: CoachStepId[], saved?: string): CoachStepId {
  // The removed yoga-day step resumes at the next step.
  const s = saved === 'confirm' ? 'note' : saved === 'run' ? 'adjust' : saved;
  return steps.find((x) => x === s) ?? steps[0];
}

/** The Monday on or before a YYYY-MM-DD date. */
export function mondayOf(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const dow = (new Date(y, (m || 1) - 1, d || 1).getDay() + 6) % 7;
  return addDays(date, -dow);
}

/** Short user-facing reason for an AI failure (from `lastCoachError`). */
export function aiFailureText(reason: 'limit' | 'unavailable' | 'timeout' | 'network' | null): string {
  switch (reason) {
    case 'limit':
      return 'AI help is paused for today.';
    case 'timeout':
      return 'AI help took too long to answer.';
    case 'network':
      return "We couldn't reach AI help.";
    case 'unavailable':
      return 'AI help is not available right now.';
    default:
      return 'We did not find anything to add from your note.';
  }
}
