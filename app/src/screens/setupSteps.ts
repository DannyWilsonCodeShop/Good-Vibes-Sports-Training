/** Setup wizard step list and navigation (pure, no UI). */
export type StepId = 'name' | 'units' | 'goal' | 'weekly' | 'weight' | 'voice' | 'health' | 'spotify' | 'done';

export const ALL_STEPS: StepId[] = ['name', 'units', 'goal', 'weekly', 'weight', 'voice', 'health', 'spotify', 'done'];

/** Steps the user may skip. */
export const OPTIONAL_STEPS: ReadonlySet<StepId> = new Set<StepId>(['weight', 'health', 'spotify']);

/** The steps to show: Apple Health only on the iPhone app. */
export function visibleSteps(steps: StepId[] = ALL_STEPS, native: boolean): StepId[] {
  return steps.filter((s) => s !== 'health' || native);
}

/** Step after `cur`, or null at the end. An unknown `cur` gives the first step. */
export function nextStep(steps: StepId[], cur: StepId): StepId | null {
  const i = steps.indexOf(cur);
  return i < 0 ? (steps[0] ?? null) : (steps[i + 1] ?? null);
}

/** Step before `cur`, or null at the start. */
export function prevStep(steps: StepId[], cur: StepId): StepId | null {
  const i = steps.indexOf(cur);
  return i > 0 ? steps[i - 1] : null;
}

/** Where to open: the saved step if it is still in the list, else the first step. */
export function resumeStep(steps: StepId[], saved?: string): StepId {
  return steps.find((s) => s === saved) ?? steps[0];
}
