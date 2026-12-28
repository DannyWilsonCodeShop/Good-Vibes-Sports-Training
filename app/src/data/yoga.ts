/**
 * Yoga: 46 traditional poses (movement and form only) and the two flows built from them.
 * Pose text is VYBE's own wording. Pictures are single images `public/exercises/<art>.png`.
 */
export interface YogaPose {
  /** Pose key, same as the art key (`yoga-<name>`). */
  key: string;
  /** Picture file name without `.png`. */
  art: string;
  name: string;
  /** Held on both sides: the picture shows side one and is flipped for side two. */
  mirror: boolean;
  /** 2 to 4 short body-area labels. */
  focus: string[];
  /** The movement skill, in plain words. */
  why: string;
  /** Ordered steps. */
  how: string[];
  /** Form cues. */
  tips: string[];
}

/** `seconds` is the hold per side. */
export interface YogaStep {
  pose: string;
  seconds: number;
  sides: 1 | 2;
  /** Short line shown under the pose name. */
  note?: string;
  /** Line the coach says at the start of the step. */
  cue?: string;
}

/** Seconds to move into a pose. */
export const YOGA_MOVE_SEC = 4;
/** Seconds to switch sides. */
export const YOGA_SWITCH_SEC = 4;

const p = (key: string, name: string, mirror: boolean, focus: string[], why: string, how: string[], tips: string[]): YogaPose => ({
  key,
  art: key,
  name,
  mirror,
  focus,
  why,
  how,
  tips,
});

export const YOGA_POSES: YogaPose[] = [
  // Warm-up and sun salutation
  p('yoga-easy-seat', 'Easy Seat', false, ['Hips', 'Spine'], 'A quiet seated base for practicing tall posture and an even, unhurried breath.', ['Sit on the floor and cross your shins.', 'Rest your hands on your knees.', 'Stack your head over your shoulders and hips.', 'Breathe in and out through the nose at an easy pace.'], ['Sit on a folded blanket if your knees rise above your hips.', 'Keep your shoulders soft and your chin level.']),
  p('yoga-childs-pose', "Child's Pose", false, ['Hips', 'Back', 'Shoulders'], 'A resting shape for practicing slow, steady breathing between harder poses.', ['Kneel with your big toes touching.', 'Sit your hips back toward your heels.', 'Fold forward and rest your forehead on the floor.', 'Reach your arms long in front of you.'], ['Spread your knees wider if your belly feels crowded.', 'Let your breath move into your back ribs.']),
  p('yoga-cat', 'Cat', false, ['Spine', 'Shoulders'], 'Trains spinal control: rounding the back one segment at a time with the breath.', ['Start on hands and knees, wrists under shoulders.', 'Breathe out and press the floor away.', 'Round your back toward the ceiling.', 'Tuck your chin toward your chest.'], ['Keep your arms straight.', 'Move slowly so each part of the spine takes part.']),
  p('yoga-cow', 'Cow', false, ['Spine', 'Chest'], 'Trains the opposite spinal movement to Cat: opening the chest while the hips stay steady.', ['Start on hands and knees.', 'Breathe in and let your belly drop toward the floor.', 'Lift your chest and tailbone.', 'Look forward without crunching your neck.'], ['Keep your shoulders away from your ears.', 'Alternate with Cat in time with your breath.']),
  p('yoga-mountain', 'Mountain', false, ['Legs', 'Posture', 'Core'], 'The base standing shape for practicing even weight, tall posture and steady balance.', ['Stand with your feet together or hip-width apart.', 'Spread your toes and press evenly through both feet.', 'Lengthen your spine and let your arms hang, palms forward.', 'Breathe steadily.'], ['Keep your knees soft, not locked.', 'Imagine a string lifting the crown of your head.']),
  p('yoga-upward-salute', 'Upward Salute', false, ['Shoulders', 'Sides of the torso', 'Legs'], 'Practices reaching overhead while the legs and core stay steady.', ['Stand in Mountain.', 'Sweep your arms out and up as you breathe in.', 'Bring your palms together overhead.', 'Lift your chest and look at your thumbs.'], ['Keep your ribs from flaring forward.', 'Keep your legs active.']),
  p('yoga-forward-fold', 'Standing Forward Fold', false, ['Hamstrings', 'Back', 'Hips'], 'Practices hinging from the hips with a relaxed neck and a steady breath.', ['Stand tall and breathe out.', 'Hinge at the hips and fold forward.', 'Let your hands reach toward the floor.', 'Let your head hang heavy.'], ['Bend your knees as much as you need.', 'Shift your weight slightly toward the balls of your feet.']),
  p('yoga-halfway-lift', 'Halfway Lift', false, ['Back', 'Hamstrings'], 'Practices a flat back while hinged at the hips, a base for many transitions.', ['From the fold, place your hands on your shins.', 'Breathe in and lengthen your spine.', 'Lift your chest until your back is flat.', 'Look just ahead of your feet.'], ['Keep your knees slightly bent.', 'Think of pulling the crown of your head forward.']),
  p('yoga-plank', 'Plank', false, ['Core', 'Shoulders', 'Arms'], 'Builds full-body tension: holding one straight line from head to heels.', ['Place your hands under your shoulders.', 'Step your feet back to a straight line.', 'Press the floor away and draw your belly in.', 'Keep your neck long.'], ['Do not let your hips sag or pike.', 'Press your heels back.']),
  p('yoga-low-plank', 'Low Plank', false, ['Arms', 'Core', 'Chest'], 'Practices lowering with control while keeping the body in a straight line.', ['Start in Plank.', 'Shift forward slightly on your toes.', 'Bend your elbows straight back, hugging your ribs.', 'Hover just above the floor.'], ['Keep your elbows close to your body.', 'Keep your shoulders level with your elbows, not below them.']),
  p('yoga-upward-dog', 'Upward-Facing Dog', false, ['Chest', 'Back', 'Arms'], 'Practices lifting the chest with strong arms while the legs stay active.', ['Lie face down with your hands beside your ribs.', 'Press into your hands and straighten your arms.', 'Lift your chest and thighs off the floor.', 'Press the tops of your feet down.'], ['Keep your shoulders away from your ears.', 'Look forward and keep your neck long.']),
  p('yoga-downward-dog', 'Downward-Facing Dog', false, ['Shoulders', 'Hamstrings', 'Calves'], 'Practices pushing the floor away while sending the hips up and back.', ['Start on hands and knees.', 'Tuck your toes and lift your hips up and back.', 'Press your hands into the floor and lengthen your spine.', 'Let your head hang between your arms.'], ['Bend your knees to keep your back long.', 'Reach your heels toward the floor without forcing them down.']),
  // Standing sequences
  p('yoga-low-lunge', "Runner's Pose (low lunge)", true, ['Hips', 'Thighs'], 'Practices an open hip and a steady front leg from a low, stable base.', ['Step one foot forward between your hands.', 'Lower your back knee to the floor or keep it lifted.', 'Bend the front knee over the ankle.', 'Keep your chest lifted and breathe.'], ['Keep your front knee in line with your toes.', 'Tuck your tailbone slightly.']),
  p('yoga-high-lunge', 'Crescent Pose (high lunge)', true, ['Legs', 'Hips', 'Shoulders'], 'Practices balance and leg strength with the arms reaching overhead.', ['From a low lunge, lift your back knee.', 'Straighten the back leg and press through the heel.', 'Sweep your arms overhead.', 'Keep your hips square to the front.'], ['Stack your front knee over your ankle.', 'Draw your lower belly in.']),
  p('yoga-warrior-1', 'Warrior I', true, ['Legs', 'Hips', 'Shoulders'], 'Practices a strong lunge with hips facing forward and arms reaching up.', ['Step one foot forward and turn the back foot out slightly.', 'Bend the front knee over the ankle.', 'Square your hips toward the front.', 'Reach your arms overhead.'], ['Press firmly through the outer edge of the back foot.', 'Keep your ribs from flaring.']),
  p('yoga-warrior-2', 'Warrior II', true, ['Legs', 'Hips', 'Shoulders'], 'Practices a wide, steady stance with strong legs and level arms.', ['Stand wide with your front toes forward and back foot turned in slightly.', 'Bend the front knee over the ankle.', 'Open your arms level to the sides.', 'Gaze over your front hand.'], ['Keep your torso centered over your hips.', 'Keep your front knee tracking over your toes.']),
  p('yoga-reverse-warrior', 'Reverse Warrior', true, ['Sides of the torso', 'Legs', 'Shoulders'], 'Practices side bending while the legs stay strong and the hips stay put.', ['Start in Warrior II.', 'Slide your back hand down your back leg.', 'Reach your front arm up and back.', 'Keep your front knee bent.'], ['Lift through your ribs before you lean.', 'Keep your front knee steady.']),
  p('yoga-triangle', 'Triangle', true, ['Hamstrings', 'Sides of the torso', 'Hips'], 'Practices reaching long over a straight leg while the chest stays open.', ['Stand wide with your front toes forward.', 'Reach forward over your front leg, then lower your hand to your shin.', 'Reach your other arm up.', 'Turn your gaze up or down.'], ['Lengthen the torso before you tilt.', 'Keep both legs straight and active.']),
  p('yoga-revolved-triangle', 'Revolved Triangle', true, ['Hamstrings', 'Spine', 'Hips'], 'Practices twisting with a long spine while the legs stay steady.', ['Stand with your feet about a leg-length apart, one foot forward.', 'Hinge forward with a flat back.', 'Place the opposite hand down and twist.', 'Reach your other arm up.'], ['Square your hips as much as you can.', 'Use a block or your shin for the hand.']),
  p('yoga-chair', 'Chair', false, ['Thighs', 'Back', 'Shoulders'], 'Builds leg strength by sitting back and keeping the chest lifted.', ['Stand with your feet together.', 'Bend your knees and send your hips back.', 'Reach your arms overhead.', 'Lift your chest.'], ['Keep your weight in your heels.', 'Keep your knees behind your toes.']),
  p('yoga-revolved-chair', 'Chair with prayer twist', true, ['Spine', 'Thighs', 'Core'], 'Practices twisting from the middle of the back while the legs hold the chair.', ['Come into Chair.', 'Bring your palms together at your chest.', 'Twist and place one elbow outside the opposite knee.', 'Press your palms together to lengthen the spine.'], ['Keep your knees level with each other.', 'Twist from your ribs, not your neck.']),
  p('yoga-side-angle', 'Extended Side Angle', true, ['Thighs', 'Sides of the torso', 'Hips'], 'Practices a deep side reach over a strong front leg.', ['Take a wide lunge with the front knee bent.', 'Place your forearm on your thigh or your hand inside the foot.', 'Reach your top arm over your ear.', 'Open your chest toward the side.'], ['Press your front knee gently against your arm.', 'Keep your back leg strong.']),
  p('yoga-side-plank', 'Side Plank', true, ['Core', 'Shoulders', 'Sides of the torso'], 'Builds side-body strength while holding one straight line on one arm.', ['Start in Plank.', 'Shift onto one hand and turn onto the edge of that foot.', 'Stack your feet or stagger them.', 'Reach your top arm up.'], ['Press the floor away.', 'Lower your bottom knee if you need to.']),
  p('yoga-warrior-3', 'Warrior III', true, ['Legs', 'Core', 'Back'], 'Practices single-leg balance with the body held in a long, level line.', ['Stand on one leg with your arms forward.', 'Hinge forward as your back leg rises behind you.', 'Make a line from your fingertips to your back heel.', 'Keep your hips level.'], ['Keep a soft bend in the standing knee.', 'Look at the floor a little ahead.']),
  p('yoga-standing-splits', 'Standing Splits', true, ['Hamstrings', 'Hips', 'Balance'], 'Practices folding on one leg with the other leg lifted behind.', ['Fold forward with your hands on the floor.', 'Shift your weight to one leg.', 'Lift the other leg straight up behind you.', 'Keep your hips level as you can.'], ['Bend the standing knee as much as you need.', 'Press your hands into the floor.']),
  p('yoga-half-moon', 'Half Moon', true, ['Legs', 'Hips', 'Sides of the torso'], 'Practices single-leg balance while the chest turns open to the side.', ['Stand on one leg with one hand on the floor ahead.', 'Lift your top leg level with the hip.', 'Stack your shoulders and open your chest.', 'Reach your top arm up.'], ['Use a block under your hand if the floor feels far.', 'Flex the lifted foot.']),
  // Balance
  p('yoga-tree', 'Tree', true, ['Balance', 'Hips', 'Legs'], 'Practices steady one-leg balance with a calm gaze and even breath.', ['Stand on one leg.', 'Place the other foot on your calf or inner thigh, not on the knee.', 'Bring your palms together at your chest.', 'Fix your eyes on one spot.'], ['Press your foot and leg into each other.', 'Grow tall through your spine.']),
  p('yoga-dancer', 'Royal Dancer', true, ['Balance', 'Thighs', 'Chest'], 'Practices balance while reaching back and forward at the same time.', ['Stand on one leg and hold the other foot behind you.', 'Reach your free arm forward.', 'Kick the foot back into your hand.', 'Lean forward slightly.'], ['Keep your hips square.', 'Use a wall for support if you need it.']),
  p('yoga-standing-leg-extension', 'Standing Leg Extension', true, ['Balance', 'Hamstrings', 'Core'], 'Practices holding a leg out in front while the back stays tall.', ['Stand on one leg.', 'Lift the other knee and hold the big toe or foot.', 'Extend the leg forward as far as you can control.', 'Keep your back tall.'], ['Use a strap around your foot if you need it.', 'Bend the knee rather than rounding the back.']),
  // Floor work
  p('yoga-crane', 'Crane (crow)', false, ['Arms', 'Core', 'Balance'], 'Practices balancing on the hands with the knees resting on the upper arms.', ['Squat with your hands on the floor, fingers wide.', 'Place your knees on the backs of your upper arms.', 'Lean forward and lift one foot, then the other.', 'Keep your gaze forward.'], ['Place a cushion in front of you.', 'Keep your elbows hugged in.']),
  p('yoga-seated-twist', 'Seated Twist', true, ['Spine', 'Hips'], 'Practices turning the torso around a long, tall spine.', ['Sit with your legs straight.', 'Bend one knee and cross it over the other leg.', 'Hug the knee and twist toward it.', 'Keep your spine tall.'], ['Twist a little more with each out-breath.', 'Keep both hips on the floor.']),
  p('yoga-frog', 'Frog', false, ['Hips', 'Inner thighs'], 'Practices a wide-knee position with the hips sitting back.', ['Start on hands and knees.', 'Slide your knees wide apart.', 'Keep your ankles in line with your knees.', 'Lower to your forearms and sit back.'], ['Pad your knees with a blanket.', 'Go only as wide as feels steady.']),
  p('yoga-bridge', 'Bridge', false, ['Glutes', 'Back', 'Thighs'], 'Practices lifting the hips with strong legs and an open chest.', ['Lie on your back with your knees bent and feet flat.', 'Press into your feet and lift your hips.', 'Roll your shoulders under and clasp your hands.', 'Keep your knees over your ankles.'], ['Keep your knees hip-width apart.', 'Keep your neck relaxed and your gaze up.']),
  p('yoga-plow', 'Plow', false, ['Back', 'Hamstrings', 'Shoulders'], 'Practices controlled rolling with the legs lowering behind the head.', ['Lie on your back with your arms along the floor.', 'Lift your legs overhead with control.', 'Lower your toes to the floor behind you.', 'Keep your neck still and breathe.'], ['Bend your knees if the floor is too far.', 'Do not turn your head.']),
  p('yoga-shoulder-stand', 'Shoulder Stand', false, ['Shoulders', 'Core', 'Back'], 'Practices an upside-down line with the weight on the shoulders and arms.', ['Lie on your back and lift your legs overhead.', 'Place your hands on your lower back.', 'Straighten your legs toward the ceiling.', 'Keep your neck still.'], ['Fold a blanket under your shoulders.', 'Keep your elbows shoulder-width apart.']),
  p('yoga-table', 'Table', false, ['Arms', 'Shoulders', 'Glutes'], 'Practices pressing the hips up from a seated start with the torso level.', ['Sit with your knees bent and hands behind you.', 'Press into your hands and feet.', 'Lift your hips until your torso is level.', 'Look forward or let your head drop back gently.'], ['Point your fingers toward your feet.', 'Keep your shoulders away from your ears.']),
  p('yoga-bound-angle', 'Cobbler (bound angle)', false, ['Hips', 'Inner thighs'], 'Practices a tall seat with the knees falling open and the soles together.', ['Sit and bring the soles of your feet together.', 'Hold your feet or ankles.', 'Sit tall and let your knees open.', 'Fold forward slightly if you like.'], ['Sit on a folded blanket.', 'Let your knees fall on their own.']),
  p('yoga-seated-forward-fold', 'Seated Forward Fold', false, ['Hamstrings', 'Back'], 'Practices folding forward from the hips over straight legs.', ['Sit with your legs straight.', 'Breathe in and lengthen your spine.', 'Hinge forward from your hips.', 'Hold your shins, ankles or feet.'], ['Bend your knees as much as you need.', 'Lead with your chest, not your head.']),
  // Core circuit and closing
  p('yoga-touch-the-sky', 'Touch the Sky', false, ['Core', 'Shoulders'], 'Builds abdominal control by lifting the shoulders while the legs stay up.', ['Lie on your back with your legs straight up.', 'Reach your arms toward the ceiling.', 'Lift your shoulders off the floor.', 'Reach a little higher with each breath.'], ['Keep your lower back on the floor.', 'Keep your neck relaxed.']),
  p('yoga-boat', 'Boat', false, ['Core', 'Hip flexors'], 'Builds core strength by holding a V shape on the sit bones.', ['Sit with your knees bent.', 'Lean back slightly and lift your feet.', 'Straighten your legs into a V.', 'Reach your arms forward.'], ['Keep your chest lifted.', 'Bend your knees if your back rounds.']),
  p('yoga-half-boat', 'Half Boat', false, ['Core', 'Hip flexors'], 'A lower-effort version of Boat for practicing core control with bent knees.', ['Sit with your knees bent.', 'Lean back slightly.', 'Lift your feet so your shins are level.', 'Reach your arms forward.'], ['Keep your spine long.', 'Keep your breathing smooth.']),
  p('yoga-scissor-legs', 'Scissor Legs', false, ['Core', 'Hip flexors'], 'Practices keeping the trunk steady while the legs move.', ['Lie on your back and lift your head and shoulders.', 'Raise both legs.', 'Lower one leg while the other stays high.', 'Switch legs in a steady rhythm.'], ['Press your lower back toward the floor.', 'Keep the movements small.']),
  p('yoga-torso-twist-1', 'Torso Twist Hold 1', true, ['Core', 'Sides of the torso'], 'Practices rotating the torso in Half Boat while the legs stay still.', ['Sit in Half Boat.', 'Bring your hands together at your chest.', 'Rotate your torso to one side.', 'Keep your feet steady.'], ['Turn from your ribs.', 'Keep your chest lifted.']),
  p('yoga-torso-twist-2', 'Torso Twist Hold 2', true, ['Core', 'Sides of the torso'], 'A harder twist in Boat: rotating the torso while the legs stay lifted.', ['Sit in Boat.', 'Bring your hands together at your chest.', 'Rotate your torso to one side.', 'Keep your legs lifted and still.'], ['Bend your knees for an easier version.', 'Keep your tailbone heavy.']),
  p('yoga-happy-baby', 'Happy Baby', false, ['Hips', 'Lower back'], 'A relaxed floor position for practicing slow breathing with the hips open.', ['Lie on your back and bend your knees toward your armpits.', 'Hold the outsides of your feet.', 'Open your knees wide.', 'Let your tailbone stay heavy.'], ['Hold behind your thighs if your feet are far.', 'Rock gently from side to side.']),
  p('yoga-corpse', 'Corpse Pose', false, ['Whole body'], 'Practices complete stillness and slow breathing at the end of the flow.', ['Lie flat on your back.', 'Let your feet fall open and your arms rest by your sides, palms up.', 'Close your eyes.', 'Let your breath settle.'], ['Place a blanket over you if you like.', 'Stay still until the time is up.']),
];

export const POSE_BY_KEY: Record<string, YogaPose> = Object.fromEntries(YOGA_POSES.map((x) => [x.key, x]));

const s = (pose: string, seconds: number, sides: 1 | 2 = 1, extra: Partial<YogaStep> = {}): YogaStep => ({ pose: `yoga-${pose}`, seconds, sides, ...extra });
/** Two-sided pose, `seconds` per side. */
const two = (pose: string, seconds: number): YogaStep => s(pose, seconds, 2);
/** Vinyasa between standing sequences: plank, low plank, upward-facing dog, downward-facing dog. */
const vinyasa = (): YogaStep[] => [s('plank', 6), s('low-plank', 6), s('upward-dog', 6), s('downward-dog', 8)];
/** One standing sequence: its poses, then the vinyasa. */
const seq = (...poses: [string, number][]): YogaStep[] => [...poses.flatMap(([pose, sec]) => (pose === 'chair' ? [s(pose, sec)] : [two(pose, sec)])), ...vinyasa()];
const round = (): YogaStep[] => [s('forward-fold', 8), s('halfway-lift', 6), s('plank', 8), s('low-plank', 8), s('upward-dog', 8), s('downward-dog', 10)];

/**
 * VYBE's own flow of traditional poses; hold times are typical class holds, edit them here.
 *
 * Blocks: warm-up and sun salutations, twelve standing sequences (each followed by the vinyasa),
 * balance, floor work, a seven-move core circuit, closing.
 *
 * Core circuit, in order:
 *   1 Touch the sky, 2 Boat, 3 Half boat, 4 Scissor legs, 5 Torso twist 1 (both sides),
 *   6 Torso twist 2 (both sides), 7 a second Boat hold.
 */
export const FULL_FLOW: YogaStep[] = [
  // Warm-up and sun salutations
  s('easy-seat', 40),
  s('cat', 30),
  s('cow', 30),
  s('childs-pose', 45),
  s('mountain', 20),
  s('upward-salute', 15),
  s('forward-fold', 20),
  s('halfway-lift', 10),
  ...round(),
  ...round(),
  ...round(),
  // Twelve standing sequences, each followed by the vinyasa
  ...seq(['low-lunge', 40], ['high-lunge', 40], ['warrior-1', 40]),
  ...seq(['warrior-1', 40], ['warrior-2', 40], ['reverse-warrior', 40]),
  ...seq(['warrior-2', 40], ['reverse-warrior', 40], ['side-angle', 40]),
  ...seq(['triangle', 40], ['revolved-triangle', 40]),
  ...seq(['revolved-triangle', 40], ['chair', 40], ['revolved-chair', 40]),
  ...seq(['chair', 40], ['revolved-chair', 40], ['high-lunge', 40]),
  ...seq(['side-angle', 40], ['side-plank', 40], ['triangle', 40]),
  ...seq(['side-plank', 40], ['warrior-2', 40], ['half-moon', 40]),
  ...seq(['warrior-3', 40], ['standing-splits', 40]),
  ...seq(['warrior-3', 40], ['half-moon', 40], ['low-lunge', 40]),
  ...seq(['half-moon', 40], ['standing-splits', 40], ['warrior-1', 40]),
  ...seq(['low-lunge', 40], ['high-lunge', 40], ['warrior-3', 40]),
  // Balance
  two('tree', 30),
  two('dancer', 30),
  two('standing-leg-extension', 30),
  // Floor work
  s('crane', 30),
  two('seated-twist', 45),
  s('cat', 30),
  s('frog', 60),
  s('bridge', 60),
  s('plow', 45),
  s('shoulder-stand', 60),
  s('table', 45),
  s('bound-angle', 60),
  s('seated-forward-fold', 60),
  // Core circuit
  s('touch-the-sky', 40),
  s('boat', 40),
  s('half-boat', 40),
  s('scissor-legs', 40),
  two('torso-twist-1', 35),
  two('torso-twist-2', 35),
  s('boat', 40),
  // Closing
  s('happy-baby', 60),
  s('childs-pose', 60),
  s('corpse', 300),
  s('easy-seat', 30, 1, { note: 'Om, three times', cue: 'Three closing Oms' }),
];

export const SHORT_FLOW: YogaStep[] = [
  // Warm-up
  s('easy-seat', 30),
  s('cat', 20),
  s('cow', 20),
  s('childs-pose', 40),
  s('mountain', 15),
  s('upward-salute', 10),
  s('forward-fold', 15),
  s('halfway-lift', 8),
  ...round(),
  // Four standing sequences with vinyasas
  ...seq(['low-lunge', 35], ['high-lunge', 35]),
  ...seq(['warrior-1', 35], ['warrior-2', 35]),
  ...seq(['triangle', 35], ['side-angle', 35]),
  ...seq(['warrior-3', 35], ['half-moon', 35]),
  // Balance
  two('tree', 30),
  two('dancer', 30),
  // Floor
  s('bridge', 50),
  two('seated-twist', 35),
  s('bound-angle', 60),
  s('seated-forward-fold', 60),
  // Core circuit
  s('boat', 35),
  s('half-boat', 35),
  s('scissor-legs', 35),
  // Closing
  s('happy-baby', 45),
  s('corpse', 180),
  s('easy-seat', 30, 1, { note: 'Om, three times', cue: 'Three closing Oms' }),
];
