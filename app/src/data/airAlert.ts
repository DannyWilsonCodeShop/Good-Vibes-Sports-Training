/**
 * Air Alert III, from videos/Docs/airalert3_uppd_by_r3w1ndz (2).pdf.
 * - Odd weeks: Mon-Wed-Fri. Even weeks: Tue-Wed-Thu. Week 13: full rest. Week 15: Mon-Tue-Thu-Fri.
 * - Burnouts and Squat Hops are Wednesday only. Week 15 has no Wednesday, so they go on its
 *   second day (Tuesday). This is an assumption; the PDF does not say.
 * - Rest at most 2 minutes between sets, massaging the muscle worked. No rest between exercises.
 */

export interface JumpExercise {
  key: string;
  name: string;
  /** Muscle to massage while resting. */
  massage: string;
  how: string;
  eachLeg?: boolean;
  wednesdayOnly?: boolean;
}

export const JUMP_EXERCISES: JumpExercise[] = [
  {
    key: 'leap-ups',
    name: 'Leap Ups',
    massage: 'thighs',
    how: 'Feet shoulder width apart, jump up looking straight ahead. Come down about 1/4 of the way and jump right back up.',
  },
  {
    key: 'calf-raises',
    name: 'Calf Raises',
    massage: 'calves',
    eachLeg: true,
    how: 'Heels off a step. Go all the way up and come slowly down. One leg, then the other.',
  },
  {
    key: 'step-ups',
    name: 'Step Ups',
    massage: 'thighs',
    eachLeg: true,
    how: 'One leg on a sturdy bench, push off with it and switch legs in the air. Do the reps on each leg.',
  },
  {
    key: 'thrust-ups',
    name: 'Thrust Ups',
    massage: 'calves',
    how: 'Feet shoulder width, knees locked. Jump using only your calves, bending only at the ankles. Go right back up.',
  },
  {
    key: 'burnouts',
    name: 'Burnouts',
    massage: 'calves',
    wednesdayOnly: true,
    how: 'Same stance as thrust ups, up as high as you can on your toes. Stay on your toes the whole time and jump.',
  },
  {
    key: 'squat-hops',
    name: 'Squat Hops',
    massage: 'thighs',
    wednesdayOnly: true,
    how: 'Hold a ball at your chest, thighs parallel, on the balls of your feet. Hop 3-5 inches. Blast off as high as you can on the last rep.',
  },
];

/** [sets, reps] per exercise in JUMP_EXERCISES order, per week. */
const CHART: Record<number, [number, number][]> = {
  1: [[2, 20], [2, 10], [2, 10], [2, 15], [1, 100], [4, 15]],
  2: [[3, 20], [2, 15], [2, 15], [2, 20], [1, 200], [4, 20]],
  3: [[3, 25], [2, 20], [2, 15], [2, 25], [1, 300], [4, 20]],
  4: [[3, 30], [2, 25], [2, 20], [2, 30], [2, 200], [4, 20]],
  5: [[4, 25], [2, 30], [2, 20], [2, 35], [2, 250], [4, 25]],
  6: [[2, 50], [2, 35], [2, 25], [2, 40], [2, 300], [4, 30]],
  7: [[4, 30], [2, 40], [2, 25], [2, 50], [2, 350], [5, 25]],
  8: [[3, 50], [2, 45], [2, 30], [2, 60], [4, 200], [5, 25]],
  9: [[4, 50], [2, 50], [2, 30], [2, 70], [3, 300], [5, 30]],
  10: [[5, 40], [2, 55], [2, 35], [2, 80], [4, 250], [5, 30]],
  11: [[6, 50], [4, 30], [2, 35], [2, 90], [4, 275], [5, 30]],
  12: [[4, 75], [4, 35], [2, 40], [2, 100], [4, 300], [6, 30]],
  14: [[3, 30], [2, 30], [2, 20], [2, 30], [1, 250], [4, 20]],
  15: [[4, 100], [4, 50], [2, 50], [2, 100], [4, 400], [5, 50]],
};

export const TOTAL_WEEKS = 15;
export const REST_WEEK = 13;

export function weekDays(week: number): string[] {
  if (week === REST_WEEK) return [];
  if (week === 15) return ['Mon', 'Tue', 'Thu', 'Fri'];
  return week % 2 === 1 ? ['Mon', 'Wed', 'Fri'] : ['Tue', 'Wed', 'Thu'];
}

/** The day that gets the Wednesday-only exercises. */
function heavyDayIndex(week: number): number {
  return week === 15 ? 1 : weekDays(week).indexOf('Wed');
}

export interface JumpPrescription {
  exercise: JumpExercise;
  sets: number;
  reps: number;
}

export function prescription(week: number, dayIndex: number): JumpPrescription[] {
  const row = CHART[week];
  if (!row) return [];
  return JUMP_EXERCISES.flatMap((exercise, i) => {
    if (exercise.wednesdayOnly && dayIndex !== heavyDayIndex(week)) return [];
    const [sets, reps] = row[i];
    return [{ exercise, sets, reps }];
  });
}

export interface JumpSlot {
  week: number;
  dayIndex: number;
  dayName: string;
}

/** The next workout, given how many days are done in each week of the current run. */
export function nextSlot(doneByWeek: Record<number, number>): JumpSlot | null {
  for (let week = 1; week <= TOTAL_WEEKS; week++) {
    const days = weekDays(week);
    const done = doneByWeek[week] ?? 0;
    if (done < days.length) return { week, dayIndex: done, dayName: days[done] };
  }
  return null;
}

export const JUMP_REST_LIMIT_SEC = 120;
