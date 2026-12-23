/**
 * Exercise library and default day plans, from "Basketball Camp Routine and 5 day PT training.pdf".
 * Each day defaults to 3 muscle groups with about 4 exercises each. Users can swap, add or remove.
 * Old weights from the PDF (e.g. 135/95/65) are not used; a baseline finds the starting weights.
 */

export type Equipment = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'kettlebell' | 'bodyweight';

/** weighted: weight + reps with recommendations. bodyweight: reps only. timed: seconds held. */
export type Tracking = 'weighted' | 'bodyweight' | 'timed';

export interface Exercise {
  id: string;
  name: string;
  equipment: Equipment;
  tracking: Tracking;
}

const ex = (id: string, name: string, equipment: Equipment, tracking: Tracking = 'weighted'): Exercise => ({
  id,
  name,
  equipment,
  tracking,
});

export const EXERCISES: Exercise[] = [
  // Push
  ex('bench-press', 'Bench Press', 'barbell'),
  ex('incline-db-bench', 'Incline DB Bench Press', 'dumbbell'),
  ex('decline-bench', 'Decline Bench Press', 'barbell'),
  ex('chest-fly', 'Chest Fly', 'dumbbell'),
  ex('push-ups', 'Push Ups', 'bodyweight', 'bodyweight'),
  ex('dips', 'Dips', 'bodyweight', 'bodyweight'),
  ex('db-shoulder-press', 'DB Shoulder Press', 'dumbbell'),
  ex('arnold-press', 'Arnold Press', 'dumbbell'),
  ex('push-press', 'Push Press', 'barbell'),
  ex('split-jerk', 'Split Jerk', 'barbell'),
  ex('handstand-push-up', 'Handstand Push Up', 'bodyweight', 'bodyweight'),
  ex('lat-pulldown', 'Lat Pulldown', 'cable'),
  ex('db-wrist-curls', 'DB Wrist Curls', 'dumbbell'),
  ex('db-forearm-curls', 'DB Forearm Curls', 'dumbbell'),
  ex('db-hammer-curls', 'DB Hammer Curls', 'dumbbell'),
  // Pull
  ex('lateral-raises', 'Lateral Raises', 'dumbbell'),
  ex('seated-cable-row', 'Seated Cable Row', 'cable'),
  ex('pull-ups', 'Pull Ups / Chin Ups', 'bodyweight', 'bodyweight'),
  ex('bent-over-rows', 'Bent-Over Rows', 'dumbbell'),
  ex('deadlift', 'Deadlift', 'barbell'),
  ex('face-pulls', 'Face Pulls', 'cable'),
  ex('straight-arm-pulldown', 'Straight-Arm Pulldown', 'cable'),
  ex('clean-and-jerk', 'Clean and Jerk', 'barbell'),
  ex('kettlebell-swings', 'Kettlebell Swings', 'kettlebell'),
  ex('cable-pulldown', 'Cable Pulldown', 'cable'),
  ex('snatch', 'Snatch', 'barbell'),
  // Legs
  ex('front-squat', 'Front Squat', 'barbell'),
  ex('back-squat', 'Back Squat', 'barbell'),
  ex('calf-raises', 'Calf Raises', 'machine'),
  ex('leg-press', 'Leg Press', 'machine'),
  ex('goblet-squat', 'Goblet Squat', 'dumbbell'),
  ex('seated-leg-curls', 'Seated Leg Curls', 'machine'),
  ex('leg-extensions', 'Leg Extensions', 'machine'),
  ex('tib-raises', 'Tib Raises', 'bodyweight', 'bodyweight'),
  ex('power-clean', 'Power Clean', 'barbell'),
  ex('adductor', 'Leg Fly Press (Interior)', 'machine'),
  ex('abductor', 'Leg Fly Press (Exterior)', 'machine'),
  // Arms + Shoulders
  ex('db-curls', 'DB Curls', 'dumbbell'),
  ex('tricep-pulldown', 'Tricep Pull-Down', 'cable'),
  ex('shrugs', 'Shoulder Shrugs', 'dumbbell'),
  ex('front-raises', 'Front Raises', 'dumbbell'),
  ex('landmine-press', 'Landmine Press', 'barbell'),
  ex('rear-delt-flys', 'Rear Delt Flys', 'dumbbell'),
  ex('skull-crusher', 'Skull Crusher', 'barbell'),
  ex('kickbacks', 'Tricep Kickbacks', 'dumbbell'),
  ex('ez-bar-curls', 'EZ Bar Curls', 'barbell'),
  // Core
  ex('hyperextension', 'Hyperextension', 'bodyweight', 'bodyweight'),
  ex('decline-sit-ups', 'Decline Sit-Ups', 'bodyweight', 'bodyweight'),
  ex('leg-raises', 'Leg Raises', 'bodyweight', 'bodyweight'),
  ex('crunches', 'Crunches', 'bodyweight', 'bodyweight'),
  ex('toes-to-bar', 'Toes to Bar', 'bodyweight', 'bodyweight'),
  ex('good-mornings', 'Good Mornings', 'barbell'),
  ex('planks', 'Planks', 'bodyweight', 'timed'),
  ex('russian-twists', 'Russian Twists', 'bodyweight', 'bodyweight'),
  ex('flutter-kicks', 'Flutter Kicks', 'bodyweight', 'bodyweight'),
  ex('cable-wood-choppers', 'Cable Wood Choppers', 'cable'),
  ex('hip-thrusts', 'Hip Thrusts', 'barbell'),
  ex('superman-holds', 'Superman Holds', 'bodyweight', 'timed'),
];

export const EXERCISE_BY_ID: Record<string, Exercise> = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));

export interface MuscleGroup {
  name: string;
  exerciseIds: string[];
}

export type DayId = 'push' | 'pull' | 'legs' | 'arms' | 'core';

export interface DayPlan {
  id: DayId;
  name: string;
  groups: MuscleGroup[];
}

export const DEFAULT_PLANS: DayPlan[] = [
  {
    id: 'push',
    name: 'Push Day',
    groups: [
      { name: 'Chest', exerciseIds: ['bench-press', 'incline-db-bench', 'chest-fly', 'dips'] },
      { name: 'Shoulders', exerciseIds: ['db-shoulder-press', 'arnold-press', 'push-press', 'handstand-push-up'] },
      { name: 'Back & Forearms', exerciseIds: ['lat-pulldown', 'db-wrist-curls', 'db-forearm-curls', 'db-hammer-curls'] },
    ],
  },
  {
    id: 'pull',
    name: 'Pull Day',
    groups: [
      { name: 'Back', exerciseIds: ['lat-pulldown', 'seated-cable-row', 'pull-ups', 'bent-over-rows'] },
      { name: 'Shoulders & Lats', exerciseIds: ['lateral-raises', 'face-pulls', 'straight-arm-pulldown', 'cable-pulldown'] },
      { name: 'Power', exerciseIds: ['deadlift', 'clean-and-jerk', 'kettlebell-swings', 'snatch'] },
    ],
  },
  {
    id: 'legs',
    name: 'Leg Day',
    groups: [
      { name: 'Quads', exerciseIds: ['front-squat', 'back-squat', 'leg-press', 'goblet-squat'] },
      { name: 'Hamstrings & Hips', exerciseIds: ['seated-leg-curls', 'deadlift', 'adductor', 'abductor'] },
      { name: 'Lower Leg & Power', exerciseIds: ['calf-raises', 'tib-raises', 'leg-extensions', 'power-clean'] },
    ],
  },
  {
    id: 'arms',
    name: 'Arms + Shoulders',
    groups: [
      { name: 'Biceps & Forearms', exerciseIds: ['db-curls', 'db-hammer-curls', 'ez-bar-curls', 'db-wrist-curls'] },
      { name: 'Triceps', exerciseIds: ['tricep-pulldown', 'skull-crusher', 'kickbacks', 'dips'] },
      { name: 'Shoulders', exerciseIds: ['shrugs', 'front-raises', 'landmine-press', 'rear-delt-flys'] },
    ],
  },
  {
    id: 'core',
    name: 'Core',
    groups: [
      { name: 'Abs', exerciseIds: ['decline-sit-ups', 'crunches', 'leg-raises', 'toes-to-bar'] },
      { name: 'Obliques & Stability', exerciseIds: ['russian-twists', 'cable-wood-choppers', 'flutter-kicks', 'planks'] },
      { name: 'Lower Back & Glutes', exerciseIds: ['hyperextension', 'good-mornings', 'hip-thrusts', 'superman-holds'] },
    ],
  },
];

export const DEFAULT_SETS = 3;

/** Daily warm-up and cool-down from the PT program. */
export interface ChecklistStep {
  /** Picture key in public/exercises/ (<art>-start.png / -end.png), when one exists. */
  art?: string;
  name: string;
  detail?: string;
}
/**
 * Guided full body stretch (the Recovery Drill, U.S. Army FM 7-22, chapter 8): five stretches, each held in
 * two positions. Used for both the warm-up and the cool-down. Keys match the pictures in public/exercises/.
 */
export interface StretchStep extends ChecklistStep {
  art: string;
  positions: [string, string];
}
export const STRETCH_READY_SEC = 10;
export const STRETCH_HOLD_SEC = 30;
export const STRETCH_SWITCH_SEC = 5;
export const FULL_BODY_STRETCH: StretchStep[] = [
  { art: 'overhead-arm-pull', name: 'Overhead Arm Pull', detail: 'Reach one arm overhead and pull it with the other hand. Then switch sides.', positions: ['Left side', 'Right side'] },
  { art: 'rear-lunge', name: 'Rear Lunge', detail: 'Step one leg back into a lunge and hold. Then switch legs.', positions: ['Left leg back', 'Right leg back'] },
  { art: 'extend-and-flex', name: 'Extend and Flex', detail: 'From the front leaning rest, lower the hips and look up. Then raise the hips and press the heels down.', positions: ['Extend', 'Flex'] },
  { art: 'thigh-stretch', name: 'Thigh Stretch', detail: 'Seated, bring one heel back toward the hip and hold. Then switch legs.', positions: ['Left leg', 'Right leg'] },
  { art: 'single-leg-over', name: 'Single-Leg Over', detail: 'Lying on your back, cross one leg over the other and hold. Then switch.', positions: ['Left leg over', 'Right leg over'] },
];
export const STRETCH_BY_KEY: Record<string, StretchStep> = Object.fromEntries(FULL_BODY_STRETCH.map((s) => [s.art, s]));

export const WARMUP: ChecklistStep[] = [
  { art: 'warmup-run', name: 'Warm up run', detail: 'Run 1 mile if you run it under 7:00, otherwise 2 miles' },
  ...FULL_BODY_STRETCH,
];
export const COOLDOWN: ChecklistStep[] = FULL_BODY_STRETCH.map((s) => ({ ...s, art: `${s.art}~cool` }));
