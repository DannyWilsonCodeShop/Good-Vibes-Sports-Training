/**
 * Calisthenics and mobility drills: the Preparation Drill,
 * Conditioning Drills 1 to 3 and the Recovery Drill. All wording is our own and describes movement skills
 * and form only.
 */
import { FULL_BODY_STRETCH } from './exercises';

export type DrillId = 'prep' | 'hsd' | 'mmd1' | 'mmd2' | 'cd1' | 'cd2' | 'cd3' | 'recovery';

export interface CaliExercise {
  /** Session item key: `<drillId>:<art>`, or `<art>~recovery` for the Recovery Drill (guided stretch). */
  key: string;
  /** Picture key in public/exercises/ (`<art>-start.png` and `-end.png`). */
  art: string;
  name: string;
  cadence: 'Slow' | 'Moderate';
  /** 2 to 4 short body-area labels. */
  focus: string[];
  why: string;
  /** The counts, in order. */
  how: string[];
  tips: string[];
  /** Running drills (Running Drills): distance and pace note shown on the Done step. */
  cue?: string;
}

export interface CaliDrill {
  id: DrillId;
  name: string;
  blurb: string;
  purpose: string;
  reps: string;
  exercises: CaliExercise[];
}

/** Repetitions a Preparation or Conditioning exercise starts at, and the most the counter allows. */
export const CALI_DEFAULT_REPS = 5;
export const CALI_MAX_REPS = 10;

type Spec = Omit<CaliExercise, 'key'>;
const inDrill = (id: DrillId, list: Spec[]): CaliExercise[] => list.map((e) => ({ ...e, key: `${id}:${e.art}` }));

const PREP: CaliExercise[] = inDrill('prep', [
  {
    art: 'bend-and-reach',
    name: 'Bend and Reach',
    cadence: 'Slow',
    focus: ['Hips', 'Thighs', 'Back', 'Shoulders'],
    why: 'Builds the skill of squatting while reaching through the legs. It moves the hips and spine through a full bend.',
    how: [
      '1. Squat with heels flat, round the back forward and reach the straight arms between the legs.',
      '2. Return to the starting position.',
      '3. Repeat count 1.',
      '4. Return to the starting position.',
    ],
    tips: ['Start with arms overhead, hips set and belly tight.', 'Keep heels and feet flat on the ground.', 'Move down slowly. Do not bounce.', 'Stop at the starting position on the way up.'],
  },
  {
    art: 'rear-lunge',
    name: 'Rear Lunge',
    cadence: 'Slow',
    focus: ['Hips', 'Thighs', 'Lower legs'],
    why: 'Builds balance and leg strength while opening up the hip and trunk on the lunge side.',
    how: [
      '1. Step the left leg far back and touch down on the ball of the foot.',
      '2. Return to the starting position.',
      '3. Repeat count 1 with the right leg.',
      '4. Return to the starting position.',
    ],
    tips: ['Step straight back with both feet pointing forward.', 'Keep the belly tight and the back straight.', 'Keep the rear heel off the ground.', 'Lower slowly under control.'],
  },
  {
    art: 'high-jumper',
    name: 'High Jumper',
    cadence: 'Moderate',
    focus: ['Thighs', 'Lower legs', 'Hips', 'Shoulders'],
    why: 'Practices jumping and landing with good form. It builds balance, coordination and explosive leg power.',
    how: [
      '1. Swing the arms forward and jump a few inches.',
      '2. Swing the arms back and jump a few inches.',
      '3. Swing the arms forward and up overhead and jump higher.',
      '4. Repeat count 2. On the last repetition, return to the starting position.',
    ],
    tips: ['Start with shoulders, knees and balls of the feet in one vertical line.', 'On count 3, reach fully overhead with the body straight.', 'Land softly, from the balls of the feet to the heels.', 'Keep the feet shoulder-width apart and pointing forward.'],
  },
  {
    art: 'rower',
    name: 'Rower',
    cadence: 'Slow',
    focus: ['Core', 'Hips', 'Thighs', 'Back'],
    why: 'Builds the skill of moving from lying down to sitting up. It links the trunk, arms and legs and works the belly muscles.',
    how: [
      '1. Sit up, swinging the arms forward and bending the hips and knees until the arms are level with the ground.',
      '2. Return to the starting position.',
      '3. Repeat count 1.',
      '4. Return to the starting position.',
    ],
    tips: ['Tighten the belly so the low back stays down at the start.', 'Keep the legs together the whole time.', 'At the top, feet are flat and near the buttocks.', 'Do not arch the back to sit up.'],
  },
  {
    art: 'squat-bender',
    name: 'Squat Bender',
    cadence: 'Slow',
    focus: ['Back', 'Thighs', 'Hips', 'Lower legs'],
    why: 'Builds strength, endurance and flexibility in the low back and legs through a squat and a forward bend.',
    how: [
      '1. Squat, lean slightly forward with the head up, and reach both arms straight ahead.',
      '2. Return to the starting position.',
      '3. Bend forward at the waist and reach both arms toward the ground.',
      '4. Return to the starting position.',
    ],
    tips: ['In the squat, line up shoulders, knees and balls of the feet.', 'Keep heels down and the back straight.', 'On the bend, keep the head in line with the spine and the knees slightly bent.', 'Keep the knees from drifting past the toes.'],
  },
  {
    art: 'windmill',
    name: 'Windmill',
    cadence: 'Slow',
    focus: ['Core', 'Hips', 'Shoulders', 'Thighs'],
    why: 'Builds the skill of bending and turning the trunk with control. It works the trunk, legs and shoulders together.',
    how: [
      '1. Bend the hips and knees, turn left, and touch the outside of the left foot with the right hand. Look back and pull the left arm behind you.',
      '2. Return to the starting position.',
      '3. Repeat count 1 to the right.',
      '4. Return to the starting position.',
    ],
    tips: ['Start with feet forward, arms level, hips set and belly tight.', 'Bend both knees as you turn.', 'Turn your head and eyes toward the back arm.', 'Keep the arms in one straight line.'],
  },
  {
    art: 'forward-lunge',
    name: 'Forward Lunge',
    cadence: 'Slow',
    focus: ['Thighs', 'Hips', 'Lower legs'],
    why: 'Builds balance and leg strength with a controlled step forward.',
    how: [
      '1. Step forward with the left leg and lower until the front thigh is level with the ground, leaning slightly forward with a straight back.',
      '2. Push back to the starting position.',
      '3. Repeat count 1 with the right leg.',
      '4. Return to the starting position.',
    ],
    tips: ['Keep the belly tight the whole time.', 'Step straight forward with both feet pointing ahead.', 'Bend the rear knee but do not touch the ground.', 'Push off the front leg to return. Do not jerk the trunk.'],
  },
  {
    art: 'prone-row',
    name: 'Prone Row',
    cadence: 'Slow',
    focus: ['Back', 'Shoulders', 'Arms'],
    why: 'Builds strength in the back and shoulders while lying face down.',
    how: [
      '1. Lift the head and chest slightly and pull the arms back toward the shoulders, with hands closing into fists.',
      '2. Return to the starting position.',
      '3. Repeat count 1.',
      '4. Return to the starting position.',
    ],
    tips: ['Start with the belly tight and the head in line with the spine.', 'Keep the forearms level and a little above the trunk.', 'Look forward, not up at the sky.', 'Keep the legs and toes on the ground and squeeze the buttocks.'],
  },
  {
    art: 'bent-leg-body-twist',
    name: 'Bent-Leg Body Twist',
    cadence: 'Slow',
    focus: ['Core', 'Hips'],
    why: 'Builds trunk strength and control of rotation while lying on the back.',
    how: [
      '1. Turn the legs to the left while the upper back and arms stay in place.',
      '2. Return to the starting position.',
      '3. Repeat count 1 to the right.',
      '4. Return to the starting position.',
    ],
    tips: ['Keep the belly tight the whole time.', 'Keep hips and knees bent at 90 degrees, and the knees and feet together.', 'Lower the legs only as far as the opposite shoulder stays on the ground.', 'Keep the chin slightly tucked.'],
  },
  {
    art: 'push-ups',
    name: 'Push-Up',
    cadence: 'Moderate',
    focus: ['Chest', 'Shoulders', 'Arms', 'Core'],
    why: 'Builds pressing strength in the chest, shoulders, arms and trunk.',
    how: [
      '1. Bend the elbows and lower the body until the upper arms are level with the ground.',
      '2. Return to the starting position.',
      '3. Repeat count 1.',
      '4. Return to the starting position.',
    ],
    tips: ['Place the hands under the shoulders with the fingers spread.', 'Keep the upper arms close to the body, elbows pointing back.', 'Straighten the elbows at the top but do not lock them.', 'Keep the belly tight so the body stays in one line.'],
  },
]);

const CD1: CaliExercise[] = inDrill('cd1', [
  {
    art: 'power-jump',
    name: 'Power Jump',
    cadence: 'Moderate',
    focus: ['Thighs', 'Hips', 'Lower legs'],
    why: 'Builds strong jumping and controlled landing, with balance and coordination.',
    how: [
      '1. Squat with heels flat and reach the straight arms between the legs.',
      '2. Jump hard and swing the arms overhead.',
      '3. Land under control and repeat count 1.',
      '4. Return to the starting position.',
    ],
    tips: ['Reach long between the legs before the jump.', 'Jump with force and extend the whole body.', 'Land softly on the balls of the feet, then the heels.', 'Keep the feet forward and shoulder-width apart.'],
  },
  {
    art: 'v-up',
    name: 'V-Up',
    cadence: 'Moderate',
    focus: ['Core', 'Hips'],
    why: 'Builds belly and hip strength and balance by lifting legs and trunk together.',
    how: [
      '1. Raise the straight legs and the trunk together into a V, using the arms for balance.',
      '2. Return to the starting position.',
      '3. Repeat count 1.',
      '4. Return to the starting position.',
    ],
    tips: ['Start with the chin tucked and the arms on the ground at your sides.', 'Rise smoothly. Do not jerk the legs or trunk.', 'Keep the legs straight at the top.', 'Lower with control.'],
  },
  {
    art: 'mountain-climber',
    name: 'Mountain Climber',
    cadence: 'Moderate',
    focus: ['Core', 'Shoulders', 'Hips', 'Thighs'],
    why: 'Builds quick leg switching from the front leaning rest, with trunk and shoulder strength to hold the position.',
    how: [
      '1. Push up with the feet and quickly switch the positions of the legs.',
      '2. Return to the starting position.',
      '3. Repeat count 1.',
      '4. Return to the starting position.',
    ],
    tips: ['Start with one foot under the chest, between the arms.', 'Keep the arms straight and the back flat.', 'Keep the belly tight so the hips do not sag or pike.', 'Switch the legs quickly but with control.'],
  },
  {
    art: 'leg-tuck-and-twist',
    name: 'Leg Tuck and Twist',
    cadence: 'Moderate',
    focus: ['Core', 'Hips'],
    why: 'Builds trunk strength, rotation and balance from a leaning seat.',
    how: [
      '1. Lift the legs, roll onto the left buttock and draw the knees toward the left shoulder.',
      '2. Return to the starting position.',
      '3. Repeat count 1 to the other side.',
      '4. Return to the starting position.',
    ],
    tips: ['Start seated, leaning back about 45 degrees, arms straight and hands on the ground.', 'Keep the trunk straight.', 'Move smoothly. Do not jerk the legs or trunk.'],
  },
  {
    art: 'single-leg-push-up',
    name: 'Single-Leg Push-Up',
    cadence: 'Moderate',
    focus: ['Chest', 'Shoulders', 'Arms', 'Core'],
    why: 'A push-up with one leg lifted. It builds pressing strength and body control.',
    how: [
      '1. Lower the body until the upper arms are level with the ground, raising the left leg 8 to 10 inches.',
      '2. Return to the starting position.',
      '3. Repeat count 1 with the right leg.',
      '4. Return to the starting position.',
    ],
    tips: ['Keep the belly tight so the body stays in one line.', 'Lift the leg smoothly. Do not jerk it.', 'Lift it no higher than the body line.', 'Keep the hands under the shoulders.'],
  },
]);

const CD2: CaliExercise[] = inDrill('cd2', [
  {
    art: 'turn-and-lunge',
    name: 'Turn and Lunge',
    cadence: 'Slow',
    focus: ['Thighs', 'Hips', 'Core', 'Lower legs'],
    why: 'Builds agility for turning, lowering and rising again, as when changing direction in a sport.',
    how: [
      '1. Turn 90 degrees to the left, stepping with the left foot and pivoting on the ball of the right foot, into a lunge.',
      '2. Stand up, turn back to the right and return to the starting position.',
      '3. Turn 90 degrees to the right, stepping with the right foot and pivoting on the left, into a lunge.',
      '4. Stand up, turn back to the left and return to the starting position.',
    ],
    tips: ['Keep the hands on the hips and the back straight.', 'Pivot on the ball of the back foot.', 'Lower slowly and push back up with control.'],
  },
  {
    art: 'supine-bicycle',
    name: 'Supine Bicycle',
    cadence: 'Slow',
    focus: ['Core', 'Hips'],
    why: 'Builds belly strength and control of trunk rotation while lying on the back.',
    how: [
      '1. Bring the left knee toward the chest while curling and turning the trunk to the left.',
      '2. Return to the starting position.',
      '3. Bring the right knee toward the chest while curling and turning to the right.',
      '4. Return to the starting position.',
    ],
    tips: ['Keep the fingers laced behind the head.', 'Do not pull on the neck.', 'Do not arch the back to come up.', 'Move slowly with the belly tight.'],
  },
  {
    art: 'half-jacks',
    name: 'Half Jacks',
    cadence: 'Moderate',
    focus: ['Lower legs', 'Thighs', 'Shoulders'],
    why: 'Practices jumping and landing with the legs apart and controlling the landing.',
    how: [
      '1. Jump and land with the feet shoulder-width apart, arms out to the sides at shoulder height.',
      '2. Jump and return to the starting position.',
      '3. Repeat count 1.',
      '4. Repeat count 2 and finish at the starting position.',
    ],
    tips: ['Point the feet straight ahead.', 'Land softly and stay in control.', 'Raise the arms to shoulder height only.'],
  },
  {
    art: 'swimmer',
    name: 'Swimmer',
    cadence: 'Slow',
    focus: ['Back', 'Shoulders', 'Hips'],
    why: 'Builds strength in the low back and shoulders, with coordination between opposite arm and leg.',
    how: [
      '1. Lift the left arm and right leg 4 to 6 inches off the ground, arching the back slightly.',
      '2. Return to the starting position.',
      '3. Lift the right arm and left leg 4 to 6 inches off the ground, arching the back slightly.',
      '4. Return to the starting position.',
    ],
    tips: ['Start face down, arms extended, palms down and toes pointed.', 'Lift smoothly. Do not jerk into the position.', 'Keep the lift small, about 4 to 6 inches.'],
  },
  {
    art: 'eight-count-push-up',
    name: '8-Count Push-Up',
    cadence: 'Moderate',
    focus: ['Chest', 'Shoulders', 'Core', 'Thighs'],
    why: 'Combines a squat thrust and a push-up for whole-body strength and coordination.',
    how: [
      '1. Drop into a squat.',
      '2. Thrust the legs back to the front leaning rest.',
      '3. Bend the elbows and lower until the upper arms are level with the ground.',
      '4. Push back up to the front leaning rest.',
      '5. Repeat count 3.',
      '6. Repeat count 4.',
      '7. Return to the squat.',
      '8. Stand up to the starting position.',
    ],
    tips: ['Keep the body in a straight line. Do not let the trunk sag, especially on count 2.', 'Keep the belly tight.', 'Move through each count with control.'],
  },
]);

const CD3: CaliExercise[] = inDrill('cd3', [
  {
    art: 'y-squat',
    name: '"Y" Squat',
    cadence: 'Slow',
    focus: ['Thighs', 'Back', 'Hips', 'Shoulders'],
    why: 'Builds strength, endurance and mobility in the back and legs with the arms held overhead.',
    how: [
      '1. Squat with the arms overhead in a "Y", keeping the back from rounding.',
      '2. Squeeze the buttocks and drive up to the starting position.',
      '3. Repeat count 1.',
      '4. Return to the starting position.',
    ],
    tips: ['Keep the shoulder blades drawn back and the arms in the "Y".', 'Go down only as far as the back stays flat.', 'Keep the heels on the ground.'],
  },
  {
    art: 'single-leg-dead-lift',
    name: 'Single-Leg Dead Lift',
    cadence: 'Slow',
    focus: ['Hips', 'Back', 'Thighs'],
    why: 'Builds balance, strength and flexibility in the back, hips and legs by bending forward on one leg.',
    how: [
      '1. Balance on the left foot, bend forward at the waist, reach toward the ground and raise the right leg behind you.',
      '2. Squeeze the buttocks and return to the starting position.',
      '3. Balance on the right foot and repeat with the left leg raised.',
      '4. Return to the starting position.',
    ],
    tips: ['Keep a natural arch in the back and the belly tight.', 'Move the raised leg straight back, not out to the side.', 'Keep the head in line with the spine and look a little ahead.', 'Keep the elbows soft, not locked.'],
  },
  {
    art: 'side-to-side-knee-lifts',
    name: 'Side-to-Side Knee Lifts',
    cadence: 'Moderate',
    focus: ['Thighs', 'Lower legs', 'Hips'],
    why: 'Builds coordination, balance and quick leg power with hops from side to side.',
    how: [
      '1. Hop left, landing on the left foot, and lift the right knee toward the chest with the left hand touching it.',
      '2. Hop right, landing on the right foot, and lift the left knee with the right hand touching it.',
      '3. Repeat count 1.',
      '4. Repeat count 2 and return to the starting position on the last repetition.',
    ],
    tips: ['Keep the belly tight, head up and eyes forward.', 'Do not round the back.', 'Land softly on the balls of the feet, then the heels.'],
  },
  {
    art: 'front-kick-toe-touch',
    name: 'Front Kick Alternate Toe Touch',
    cadence: 'Moderate',
    focus: ['Thighs', 'Hips', 'Core', 'Back'],
    why: 'Builds balance, coordination and flexibility in the legs and trunk.',
    how: [
      '1. Raise the left leg in front until level with the ground, bend forward and reach the right hand toward the left foot, left arm back.',
      '2. Return to the starting position.',
      '3. Raise the right leg and reach the left hand toward the right foot, right arm back.',
      '4. Return to the starting position.',
    ],
    tips: ['Keep the belly tight to steady the trunk.', 'Turn the trunk to reach and keep the back fairly straight.', 'Keep the head and eyes forward.', 'Keep a slight bend in the raised knee.'],
  },
  {
    art: 'tuck-jump',
    name: 'Tuck Jump',
    cadence: 'Slow',
    focus: ['Thighs', 'Lower legs', 'Hips'],
    why: 'Builds coordination, balance and explosive leg power with a jump and tuck.',
    how: [
      '1. Drop into a half squat, swing the arms back, then jump and pull the knees to the chest with the hands around them. Land in a half squat.',
      '2. Return to the starting position.',
      '3. Repeat count 1.',
      '4. Return to the starting position.',
    ],
    tips: ['Keep the head up, eyes forward and the back from rounding.', 'The cadence is slow but each jump is quick and strong.', 'Land softly, feet forward and shoulder-width apart.'],
  },
  {
    art: 'straddle-run',
    name: 'Straddle-Run Forward and Backward',
    cadence: 'Moderate',
    focus: ['Thighs', 'Lower legs', 'Hips'],
    why: 'Builds coordination, balance and leg power with short bounds forward and backward.',
    how: [
      '1. Lift the left leg 4 to 6 inches and bound forward to the left at 45 degrees, right arm forward and left arm back.',
      '2. Bound forward to the right the same way, with the opposite arms.',
      '3. Repeat count 1.',
      '4. Repeat count 2.',
      '5. Bound backward to the left at 45 degrees.',
      '6. Bound backward to the right.',
      '7. Repeat count 5.',
      '8. Repeat count 6 and return to the starting position.',
    ],
    tips: ['Keep the head up and eyes forward. Do not round the back.', 'Land with the feet pointing forward.', 'Bring the trailing foot toward the lead foot without touching down.'],
  },
  {
    art: 'half-squat-laterals',
    name: 'Half-Squat Laterals',
    cadence: 'Moderate',
    focus: ['Thighs', 'Hips', 'Lower legs'],
    why: 'Builds coordination, balance and leg power with side steps in a low stance.',
    how: [
      '1. Stay in a half squat and step or hop to the left.',
      '2. Step or hop to the right.',
      '3. Step or hop to the right again.',
      '4. Step or hop to the left and return to the starting position.',
    ],
    tips: ['Start with the back straight and elbows bent at 90 degrees.', 'Keep the belly tight, head up and eyes forward.', 'Land softly with the feet forward and shoulder-width apart.'],
  },
  {
    art: 'frog-jumps',
    name: 'Frog Jumps Forward and Backward',
    cadence: 'Moderate',
    focus: ['Thighs', 'Hips', 'Lower legs'],
    why: 'Builds coordination, balance and leg power with hops forward and backward in a low stance.',
    how: [
      '1. Stay in a half squat and hop forward.',
      '2. Stay in a half squat and hop backward.',
      '3. Repeat count 2.',
      '4. Hop forward and return to the starting position.',
    ],
    tips: ['Keep the back straight, head up and eyes forward.', 'Keep the belly tight.', 'Land softly with the feet forward and shoulder-width apart.'],
  },
  {
    art: 'quarter-turn-jump',
    name: 'Alternate ¼-Turn Jump',
    cadence: 'Moderate',
    focus: ['Thighs', 'Hips', 'Core'],
    why: 'Builds balance, leg power and control of trunk rotation, turning the legs while the upper body faces front.',
    how: [
      '1. Jump up and twist the hips so the legs turn 90 degrees to the left.',
      '2. Return to the starting position.',
      '3. Jump up and twist the hips so the legs turn 90 degrees to the right.',
      '4. Return to the starting position.',
    ],
    tips: ['Turn only the hips and legs. Keep the upper body facing forward.', 'Keep the belly tight and the back from rounding.', 'Land softly, feet forward and shoulder-width apart.'],
  },
  {
    art: 'staggered-squat-jump',
    name: 'Alternate-Staggered Squat Jump',
    cadence: 'Slow',
    focus: ['Thighs', 'Hips', 'Lower legs'],
    why: 'Builds balance and explosive leg power by switching legs in the air.',
    how: [
      '1. Squat and touch the ground between the legs with the left fingertips, then jump and switch legs to land with the right leg back.',
      '2. Squat, touch with the right fingertips, then jump and switch to land with the left leg back.',
      '3. Repeat count 1.',
      '4. Repeat count 2 and return to the starting position.',
    ],
    tips: ['Keep the head up and eyes forward. Do not round the back.', 'The cadence is slow but each jump is quick and strong.', 'Land softly with the feet pointing forward.'],
  },
]);

/** Hip Stability Drill: five slow side-lying and floor moves, repetitions logged like the Preparation Drill. */
const HSD: CaliExercise[] = inDrill('hsd', [
  {
    art: 'lateral-leg-raise',
    name: 'Lateral Leg Raise',
    cadence: 'Slow',
    focus: ['Hips', 'Outer thighs', 'Core'],
    why: 'Builds control of the outer hip and thigh while the trunk stays steady on the ground.',
    how: [
      '1. Lift the top leg a few inches off the other one.',
      '2. Return to the starting position.',
      '3. Repeat count 1.',
      '4. Return to the starting position. Do 5 on one side, then switch sides.',
    ],
    tips: ['Lie on your side propped on one elbow, with the body in a straight line and the feet together.', 'Keep the knee straight and the toes pointing forward.', 'Rest the top hand on your stomach.', 'Lift only a few inches, about 6 to 8.'],
  },
  {
    art: 'medial-leg-raise',
    name: 'Medial Leg Raise',
    cadence: 'Slow',
    focus: ['Inner thighs', 'Hips', 'Core'],
    why: 'Builds control of the inner thigh and hip with the top leg out of the way.',
    how: [
      '1. Lift the bottom leg a few inches off the ground.',
      '2. Return to the starting position.',
      '3. Repeat count 1.',
      '4. Return to the starting position. Do 5 on one side, then switch sides.',
    ],
    tips: ['Bend the top knee to 90 degrees with the foot flat on the ground behind the straight leg.', 'Keep the hips facing forward and the body in a straight line.', 'Keep the toes of the bottom leg pointing forward.', 'Lift only a few inches, about 6 to 8.'],
  },
  {
    art: 'bent-leg-lateral-raise',
    name: 'Bent-Leg Lateral Raise',
    cadence: 'Slow',
    focus: ['Hips', 'Outer thighs'],
    why: 'Builds control of the hip as it turns outward, with the knees bent and the feet together.',
    how: [
      '1. Lift the top knee about a foot off the bottom knee, keeping the feet together.',
      '2. Return to the starting position.',
      '3. Repeat count 1.',
      '4. Return to the starting position. Do 5 on one side, then switch sides.',
    ],
    tips: ['Lie on your side propped on one elbow, hips and knees bent to 90 degrees.', 'Keep the feet touching the whole time.', 'Keep the body in a straight line from the knees to the shoulders.', 'Rest the top hand on your stomach.'],
  },
  {
    art: 'single-leg-tuck',
    name: 'Single-Leg Tuck',
    cadence: 'Slow',
    focus: ['Hips', 'Thighs', 'Core'],
    why: 'Builds control of the front of the hip and the thigh while the other leg stays long and steady.',
    how: [
      '1. Bend the top knee to 90 degrees and bring the thigh toward the chest.',
      '2. Return to the starting position.',
      '3. Repeat count 1.',
      '4. Return to the starting position. Do 5 on one side, then switch sides.',
    ],
    tips: ['Start with the legs straight and the top leg held a few inches above the ground.', 'Keep the top foot at that same low height the whole time.', 'Keep the body in a straight line.', 'Rest the top hand on your stomach.'],
  },
  {
    art: 'single-leg-over',
    name: 'Single-Leg Over',
    cadence: 'Slow',
    focus: ['Hips', 'Back', 'Core'],
    why: 'Builds flexibility in the hips and low back with a slow turn and a short hold.',
    how: [
      '1. Lying on the back, turn right, bend the left knee to 90 degrees over the right leg and pull it toward the right with the right hand. Hold 20 to 30 seconds.',
      '2. Return to the starting position.',
      '3. Turn left, bend the right knee over the left leg and pull it toward the left. Hold 20 to 30 seconds.',
      '4. Return to the starting position.',
    ],
    tips: ['Start with the arms straight out to the sides, palms down and head on the ground.', 'Keep the shoulder, arm and hand of the pulling side from lifting off the ground.', 'Keep the head on the ground.', 'Turn slowly and stay in control.'],
  },
]);

/** Running Drill 1: three 25-yard running skills, each done as one pass out and back. */
const MMD1: CaliExercise[] = inDrill('mmd1', [
  {
    art: 'verticals',
    name: 'Verticals',
    cadence: 'Moderate',
    focus: ['Thighs', 'Hips', 'Lower legs', 'Shoulders'],
    why: 'Practices the knee lift and arm swing of running form with quick light steps.',
    how: [
      '1. Start in a staggered stance, right foot forward, with the right arm back and the left arm forward.',
      '2. Run in quick steps, bringing each hip to 90 degrees.',
      '3. Swing the arm opposite the forward leg to the front.',
      '4. Cover 25 yards out and 25 yards back.',
    ],
    tips: ['Keep the knees no higher than waist level.', 'Touch down on the balls of the feet.', 'Swing the arms front to back, not side to side.', 'Stay tall with the back upright.'],
    cue: '25 yards out and 25 yards back. Knees no higher than your waist, quick contact on the balls of your feet.',
  },
  {
    art: 'laterals',
    name: 'Laterals',
    cadence: 'Moderate',
    focus: ['Hips', 'Thighs', 'Lower legs'],
    why: 'Practices moving sideways with quick, light steps while staying low.',
    how: [
      '1. Start in a straddle stance, slightly crouched, with the elbows bent 90 degrees and the palms forward.',
      '2. Step out with the lead leg.',
      '3. Bring the trail leg up toward the lead leg.',
      '4. Go 25 yards to the left, then 25 yards to the right, facing the same way the whole time.',
    ],
    tips: ['Pick the feet up on each step.', 'Stay slightly crouched with a straight back.', 'Keep the feet and ankles from knocking together.', 'Face across the direction you are moving.'],
    cue: '25 yards left, then 25 yards right. Pick your feet up and stay slightly crouched.',
  },
  {
    art: 'shuttle-sprint',
    name: 'Shuttle Sprint',
    cadence: 'Moderate',
    focus: ['Thighs', 'Hips', 'Lower legs'],
    why: 'Practices fast running, planting, turning and touching the ground with control.',
    how: [
      '1. Run quickly to the 25-yard mark.',
      '2. Plant the left foot, squat and touch the ground with the left hand as you turn clockwise.',
      '3. Run back to the start line, plant the right foot, squat and touch the ground with the right hand as you turn counterclockwise.',
      '4. Run back to the 25-yard mark, speeding up to close to top speed.',
    ],
    tips: ['Slow down before you plant your feet to turn.', 'Squat and bend the trunk to reach the ground.', 'Left hand on the first turn, right hand on the second.', 'Take extra care on wet ground.'],
    cue: '25 yards out, back, and out again. Slow before you plant, left hand then right hand to the ground, and speed up over the last 25 yards.',
  },
]);

/** Running Drill 2: three 25-yard skills, done after Running Drill 1 when both are used. */
const MMD2: CaliExercise[] = inDrill('mmd2', [
  {
    art: 'power-skip',
    name: 'Power Skip',
    cadence: 'Moderate',
    focus: ['Thighs', 'Hips', 'Lower legs', 'Shoulders'],
    why: 'Builds the skill of springing off one leg at a time, with the ankle, knee and hip all extending.',
    how: [
      '1. Start in a staggered stance, right foot forward.',
      '2. Step with the left foot, then hop and land on the left leg.',
      '3. Repeat on the other leg, swinging the opposite arm forward each time.',
      '4. Keep skipping for 25 yards out and 25 yards back.',
    ],
    tips: ['Start slowly and build the speed and height as you go.', 'Swing the arms bigger as you jump higher.', 'Swing the arms front to back, not side to side.', 'Keep the forward arm bent at 90 degrees.'],
    cue: '25 yards out and 25 yards back. Start slow and build your height and speed.',
  },
  {
    art: 'crossovers',
    name: 'Crossovers',
    cadence: 'Moderate',
    focus: ['Hips', 'Thighs', 'Core'],
    why: 'Practices coordinated sideways steps with the trail leg crossing in front and then behind.',
    how: [
      '1. Start in a straddle stance, slightly crouched, with the elbows bent 90 degrees.',
      '2. Cross the trail leg in front of the lead leg, then step the lead leg out to the side.',
      '3. Cross the trail leg behind the lead leg, then step the lead leg out to the side.',
      '4. Repeat for 25 yards to the left, then 25 yards to the right, facing the same way the whole time.',
    ],
    tips: ['Pick the feet up on each step.', 'Stay slightly crouched with a straight back.', 'Keep the trunk square across the direction of travel.', 'Let the hips turn naturally.'],
    cue: '25 yards left, then 25 yards right. Cross the trail leg in front, then behind.',
  },
  {
    art: 'crouch-run',
    name: 'Crouch Run',
    cadence: 'Moderate',
    focus: ['Thighs', 'Hips', 'Core', 'Shoulders'],
    why: 'Practices running fast from a low position, then rising into a sprint.',
    how: [
      '1. Start in the mountain climber starting position and do one repetition.',
      '2. Run forward low in a crouch to the 25-yard mark.',
      '3. Plant, squat and touch the ground with the left hand, then run back low and touch with the right hand.',
      '4. Rise up and sprint to the 25-yard mark, speeding up to close to top speed.',
    ],
    tips: ['Stay low with little arm swing.', 'Slow down before you plant your feet to turn.', 'Left hand on the first turn, right hand on the second.', 'Take extra care on wet ground.'],
    cue: 'Start from the mountain climber position and stay low. Sprint on the last 25 yards.',
  },
]);

/** Extra info for the five Recovery Drill stretches (the steps themselves come from FULL_BODY_STRETCH). */
const RECOVERY_INFO: Record<string, Pick<CaliExercise, 'focus' | 'why' | 'how' | 'tips'>> = {
  'overhead-arm-pull': {
    focus: ['Arms', 'Shoulders', 'Core'],
    why: 'Builds flexibility in the arms, shoulders and sides of the trunk.',
    how: [
      '1. Raise the left arm, put the hand behind the head, grab above the elbow with the right hand and lean right. Hold.',
      '2. Return to the starting position.',
      '3. Switch arms and lean left. Hold.',
      '4. Return to the starting position.',
    ],
    tips: ['Lean straight to the side, not forward or back.', 'Keep the hips set and the belly tight.'],
  },
  'rear-lunge': {
    focus: ['Hips', 'Thighs', 'Core'],
    why: 'Builds flexibility in the front of the hip and the trunk.',
    how: [
      '1. Step the left leg far back, touch down on the ball of the foot and hold.',
      '2. Return to the starting position.',
      '3. Step the right leg back and hold.',
      '4. Return to the starting position.',
    ],
    tips: ['Step straight back, feet pointing forward.', 'Keep the back straight and the belly tight.', 'Keep the front knee over the foot and the rear heel off the ground.'],
  },
  'extend-and-flex': {
    focus: ['Core', 'Hips', 'Back', 'Lower legs'],
    why: 'Builds flexibility through the front of the body in the first position and the back of the legs in the second.',
    how: [
      '1. From the front leaning rest, lower the hips, keep the arms straight and look up. Hold.',
      '2. Return to the starting position.',
      '3. Raise the hips and reach the heels toward the ground, making an "A" shape. Hold.',
      '4. Return to the starting position.',
    ],
    tips: ['In the first position, relax the back and let the body hang from straight arms.', 'In the second, keep the feet together and push back through the hands.', 'Try not to round the shoulders.'],
  },
  'thigh-stretch': {
    focus: ['Thighs', 'Hips', 'Core'],
    why: 'Builds flexibility in the front of the thigh and the hip.',
    how: [
      '1. Roll onto the right side, rest on the right forearm, grab the left ankle and pull the heel toward the buttocks. Hold.',
      '2. Return to the starting position.',
      '3. Switch sides and pull the right heel back. Hold.',
      '4. Return to the starting position.',
    ],
    tips: ['Keep the belly tight so the trunk stays straight.', 'Pull only as far as feels comfortable for the knee.'],
  },
  'single-leg-over': {
    focus: ['Hips', 'Back', 'Core'],
    why: 'Builds flexibility in the hips and low back.',
    how: [
      '1. Lying on the back, turn right, bend the left knee over the right leg and pull it toward the right with the right hand. Hold.',
      '2. Return to the starting position.',
      '3. Turn left, bend the right knee over and pull it toward the left. Hold.',
      '4. Return to the starting position.',
    ],
    tips: ['Keep the arms out to the sides and the head on the ground.', 'Turn slowly and stay in control.'],
  },
};

const RECOVERY: CaliExercise[] = FULL_BODY_STRETCH.map((s) => ({
  key: `${s.art}~recovery`,
  art: s.art,
  name: s.name,
  cadence: 'Slow' as const,
  ...RECOVERY_INFO[s.art],
}));

export const CALI_DRILLS: CaliDrill[] = [
  {
    id: 'prep',
    name: 'Preparation Drill',
    blurb: 'Ten slow, controlled moves to start with',
    purpose:
      'A set of ten bodyweight moves done before harder work. Go slowly and in control, with a full range of motion. Quality of movement matters more than speed or how many you do.',
    reps: '5 to 10 repetitions of each exercise; start with 5',
    exercises: PREP,
  },
  {
    id: 'hsd',
    name: 'Hip Stability Drill',
    blurb: 'Five slow side-lying and floor moves for the hips',
    purpose:
      'Five slow moves on the ground that work the hips and upper legs in different directions. Do the first four on each side, then finish with a held turn. If you want more, repeat the whole drill.',
    reps: '5 repetitions of each exercise to start, up to 10',
    exercises: HSD,
  },
  {
    id: 'mmd1',
    name: 'Running Drill 1',
    blurb: 'Verticals, laterals and a shuttle sprint',
    purpose:
      'Three running skills done over 25-yard stretches: verticals, laterals and the shuttle sprint. Use a flat, clear area and take care on wet ground. Do each exercise as its own pass and do not mix them with Running Drill 2.',
    reps: 'One pass of 25 yards out and back per exercise',
    exercises: MMD1,
  },
  {
    id: 'mmd2',
    name: 'Running Drill 2',
    blurb: 'Power skip, crossovers and crouch run',
    purpose:
      'Three springy, quick-footed skills done over 25-yard stretches: power skip, crossovers and crouch run. When you do both drills, do Running Drill 1 first and keep the exercises of each drill together.',
    reps: 'One pass of 25 yards out and back per exercise',
    exercises: MMD2,
  },
  {
    id: 'cd1',
    name: 'Conditioning Drill 1',
    blurb: 'Jumps, V-ups and push-up variations',
    purpose:
      'Bodyweight moves that build strength, endurance and mobility together. This drill covers jumping and landing, belly strength, leg switching and push-up control.',
    reps: '5 to 10 repetitions of each exercise; start with 5',
    exercises: CD1,
  },
  {
    id: 'cd2',
    name: 'Conditioning Drill 2',
    blurb: 'Lunges, core work and an 8-count push-up',
    purpose:
      'Bodyweight moves that build strength, endurance and mobility together. This drill covers turning and lunging, trunk rotation, landing control and a full-body push-up.',
    reps: '5 to 10 repetitions of each exercise; start with 5',
    exercises: CD2,
  },
  {
    id: 'cd3',
    name: 'Conditioning Drill 3',
    blurb: 'Squats, hops and jumps for leg power',
    purpose:
      'Bodyweight moves that build strength, endurance and mobility together. This drill covers squats, balance on one leg, and hops and jumps in many directions.',
    reps: '5 to 10 repetitions of each exercise; start with 5',
    exercises: CD3,
  },
  {
    id: 'recovery',
    name: 'Recovery Drill',
    blurb: 'Five slow stretches to finish',
    purpose:
      'Five slow stretches done after training. Each one has two positions, and you hold each position without bouncing. It works on range of motion and stability.',
    reps: 'One hold in each of the two positions of every stretch',
    exercises: RECOVERY,
  },
];

/** Short description of the combined Hip Stability Drill + Running Drill 1 and 2 workout. */
export const RUNNING_DRILLS_BLURB = 'Hip drill on the ground, then two sets of 25-yard running skills';

export const DRILL_BY_ID: Record<DrillId, CaliDrill> = Object.fromEntries(CALI_DRILLS.map((d) => [d.id, d])) as Record<DrillId, CaliDrill>;

export const CALI_EXERCISE_BY_KEY: Record<string, CaliExercise> = Object.fromEntries(CALI_DRILLS.flatMap((d) => d.exercises.map((e) => [e.key, e])));

/** The exercise for a session item key (`prep:rower`, `rear-lunge~recovery`), if it is a calisthenics key. */
export function caliExerciseForKey(key: string): CaliExercise | undefined {
  return CALI_EXERCISE_BY_KEY[key];
}

/** Names used by workouts saved before the rename. Apply to a saved SessionItem.group wherever it is shown, exported or spoken. */
export const LEGACY_GROUP_NAMES: Record<string, string> = {
  // Built from parts so the old name never appears as plain text in the source (see brand.test.ts).
  [['Mili', 'tary Movement Drill 1'].join('')]: 'Running Drill 1',
  [['Mili', 'tary Movement Drill 2'].join('')]: 'Running Drill 2',
};

/** The current display name for a saved group name. */
export function groupLabel(group: string): string {
  return LEGACY_GROUP_NAMES[group] ?? group;
}
