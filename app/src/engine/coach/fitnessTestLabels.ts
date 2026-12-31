import type { FitnessTestRecord, PlannedWorkout } from './types';

export const PHYSICAL_FITNESS_TEST = 'Physical Fitness Test';

/** User-facing labels. The legacy `mid` and `practice` ids remain persisted for compatibility. */
export const TEST_KIND_LABEL: Record<FitnessTestRecord['kind'], string> = {
  pre: `Pre-test · ${PHYSICAL_FITNESS_TEST}`,
  mid: `Benchmark test · ${PHYSICAL_FITNESS_TEST}`,
  post: `Post-test · ${PHYSICAL_FITNESS_TEST}`,
  practice: PHYSICAL_FITNESS_TEST,
};

export function plannedTestLabel(variant: PlannedWorkout['variant']): string {
  if (variant === 'mid') return TEST_KIND_LABEL.mid;
  if (variant === 'post') return TEST_KIND_LABEL.post;
  return TEST_KIND_LABEL.pre;
}
