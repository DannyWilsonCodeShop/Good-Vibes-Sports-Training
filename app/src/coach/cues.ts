import type { SegmentKind } from '../engine/intervals';
import type { Session, SessionItem, Tracking } from '../engine/types';
import type { GoalId } from '../engine/weightEngine';
import { CUE_IDS, type CueId } from './voiceManifest';

const CUE_SET = new Set<string>(CUE_IDS);

export function isCueId(value: string): value is CueId {
  return CUE_SET.has(value);
}

function existingCue(value: string): CueId | null {
  return isCueId(value) ? value : null;
}

const STRENGTH_KEY_OVERRIDES: Readonly<Record<string, string>> = {
  adductor: 'leg-fly-interior',
  abductor: 'leg-fly-exterior',
  shrugs: 'shoulder-shrugs',
  kickbacks: 'tricep-kickbacks',
};

export function strengthExerciseCue(key: string): CueId | null {
  return existingCue(`strength-${STRENGTH_KEY_OVERRIDES[key] ?? key}`);
}

export function plyometricExerciseCue(key: string): CueId | null {
  return existingCue(key.startsWith('plyo-') ? key : `plyo-${key}`);
}

const CALISTHENICS_ART_OVERRIDES: Readonly<Record<string, string>> = {
  'push-ups': 'push-up',
};

/** Calisthenics recordings include the exercise name, cadence, and complete running-drill cue. */
export function calisthenicsExerciseCue(key: string): CueId | null {
  const art = key.includes(':') ? key.slice(key.indexOf(':') + 1) : key;
  const normalized = art.replace(/~recovery$/, '');
  return existingCue(`cali-${CALISTHENICS_ART_OVERRIDES[normalized] ?? normalized}`);
}

const BASKETBALL_SECTION_CUES = {
  warmup: 'hoops-section-01',
  'ball-handling': 'hoops-section-02',
  'stretch-1': 'hoops-section-03',
  'stretch-2': 'hoops-section-04',
  'stretch-3': 'hoops-section-05',
  sprints: 'hoops-section-06',
  defense: 'hoops-section-07',
  passing: 'hoops-section-08',
  'box-out': 'hoops-section-09',
  layups: 'hoops-section-10',
  shooting: 'hoops-section-11',
  fun: 'hoops-section-12',
} as const satisfies Readonly<Record<string, CueId>>;

const BASKETBALL_DRILL_CUES = {
  'warmup/bw-waist': 'hoops-backwards-ball-waist',
  'warmup/bw-head': 'hoops-backwards-ball-head',
  'warmup/bw-behind': 'hoops-backwards-behind-back',
  'warmup/bw-legs': 'hoops-backwards-between-legs',
  'warmup/lunges': 'hoops-lunges',
  'ball-handling/down-r-back-l': 'hoops-down-right-back-left',
  'ball-handling/crossover': 'hoops-crossover',
  'ball-handling/between-cross': 'hoops-between-leg-cross',
  'ball-handling/behind-back': 'hoops-behind-back',
  'ball-handling/in-out': 'hoops-in-and-out',
  'ball-handling/protective': 'hoops-protective-dribble',
  'ball-handling/spin': 'hoops-two-dribble-spin',
  'ball-handling/combo': 'hoops-fun-combo',
  'stretch-1/arm-circles': 'hoops-arm-circles',
  'stretch-1/elastic': 'hoops-elastic-stretch',
  'stretch-1/shoulder': 'hoops-shoulder-stretch',
  'stretch-1/tricep': 'hoops-tricep-stretch',
  'stretch-1/toe-touch': 'hoops-toe-touch',
  'stretch-2/wall-shoulder': 'hoops-wall-shoulder',
  'stretch-2/wall-ankle': 'hoops-wall-ankle',
  'stretch-2/wall-quad': 'hoops-wall-quad',
  'stretch-2/wall-calf': 'hoops-calf-raises',
  'stretch-2/wall-tib': 'hoops-front-tib-raises',
  'stretch-3/runners': 'hoops-runners-stretch',
  'stretch-3/wrist': 'hoops-wrist-stretch',
  'stretch-3/cat': 'hoops-cat-stretch',
  'stretch-3/toe-reach': 'hoops-seated-toe-reach',
  'stretch-3/r-flat': 'hoops-right-leg-flat',
  'stretch-3/l-flat': 'hoops-left-leg-flat',
  'stretch-3/butterfly': 'hoops-butterfly',
  'sprints/seventeens': 'hoops-seventeens',
  'defense/full-court': 'hoops-full-court-defense',
  'passing/chest-pass': 'hoops-chest-pass',
  'passing/overhead-pass': 'hoops-overhead-pass',
  'passing/bounce-pass': 'hoops-bounce-pass',
  'box-out/contest-box': 'hoops-contest-box-out',
  'box-out/rebound': 'hoops-rebound',
  'box-out/put-together': 'hoops-put-it-together',
  'layups/r-attack': 'hoops-right-hand-attack',
  'layups/r-layup': 'hoops-right-hand-layup',
  'layups/l-attack': 'hoops-left-hand-attack',
  'layups/l-layup': 'hoops-left-hand-layup',
  'shooting/form': 'hoops-form-shooting',
  'shooting/bank': 'hoops-form-bank-shots',
  'shooting/pull-up': 'hoops-one-dribble-pull-up',
  'fun/game': 'hoops-king-of-the-hill',
} as const satisfies Readonly<Record<string, CueId>>;

export function basketballSectionCue(sectionKey: string): CueId | null {
  return BASKETBALL_SECTION_CUES[sectionKey as keyof typeof BASKETBALL_SECTION_CUES] ?? null;
}

export function basketballDrillCue(key: string): CueId | null {
  return BASKETBALL_DRILL_CUES[key as keyof typeof BASKETBALL_DRILL_CUES] ?? null;
}

/** The supplied numbered recordings cover three-set call-outs; other plans use only the exact last-set cue. */
export function setCues(setNumber: number, targetSets: number): CueId[] {
  if (targetSets <= 1 || setNumber < 1 || setNumber > targetSets) return [];
  if (targetSets === 3 && setNumber === 1) return ['set-1-of-3'];
  if (targetSets === 3 && setNumber === 2) return ['set-2-of-3'];
  if (setNumber === targetSets) return ['last-set'];
  return [];
}

const GOAL_CUES: Readonly<Record<GoalId, CueId>> = {
  strength: 'aim-6-8',
  strengthEndurance: 'aim-8-10',
  endurance: 'aim-10-12',
};

export interface StrengthCueOptions {
  goal: GoalId;
  knownWeight: boolean;
  warmup?: boolean;
  setNumber?: number;
  targetSets?: number;
  tracking?: Tracking;
}

export function strengthItemCues(key: string, options: StrengthCueOptions): CueId[] {
  const exercise = strengthExerciseCue(key);
  if (!exercise) return [];
  const tracking = options.tracking ?? 'weighted';
  if (options.warmup) {
    return [exercise, 'warmup-set', options.knownWeight ? 'weight-shown' : 'light-weight', 'does-not-count'];
  }
  const cues: CueId[] = [exercise, ...setCues(options.setNumber ?? 1, options.targetSets ?? 1)];
  if (tracking === 'weighted') cues.push(options.knownWeight ? 'weight-shown' : 'starting-weight');
  if (tracking !== 'timed') cues.push(GOAL_CUES[options.goal]);
  return cues;
}

export function strengthSetupCues(item: SessionItem, goal: GoalId, knownWeight: boolean, warmup: boolean): CueId[] {
  const exercise = strengthExerciseCue(item.key);
  if (!exercise) return ['get-set-up'];
  if (item.tracking !== 'weighted') return ['get-set-up', exercise];
  return [
    'get-set-up',
    exercise,
    ...(warmup ? (['warmup-set'] as CueId[]) : []),
    knownWeight ? 'weight-shown' : warmup ? 'light-weight' : 'starting-weight',
    ...(warmup ? (['does-not-count'] as CueId[]) : []),
    ...(warmup ? [] : [GOAL_CUES[goal]]),
  ];
}

export function plyometricItemCues(item: Pick<SessionItem, 'key' | 'sets' | 'targetSets'>, eachLeg: boolean): CueId[] {
  const exercise = plyometricExerciseCue(item.key);
  if (!exercise) return [];
  return [exercise, ...setCues(item.sets.length + 1, item.targetSets), 'do-reps-shown', ...(eachLeg ? (['each-leg'] as CueId[]) : [])];
}

export function basketballItemCues(session: Session, index: number): CueId[] {
  const item = session.items[index];
  if (!item) return [];
  const [sectionKey] = item.key.split('/');
  const firstInSection = session.items.findIndex((candidate) => candidate.group === item.group) === index && item.sets.length === 0;
  const section = firstInSection ? basketballSectionCue(sectionKey) : null;
  const drill = basketballDrillCue(item.key);
  const action: CueId | null = item.tracking === 'seconds' || item.tracking === 'timed' ? 'tap-start-ready' : item.tracking === 'count' ? 'count-your-makes' : null;
  return [
    ...(section ? [section] : []),
    ...(drill ? [drill] : []),
    ...setCues(item.sets.length + 1, item.targetSets),
    ...(action ? [action] : []),
  ];
}

export interface SessionItemCueOptions {
  knownWeight?: boolean;
  warmup?: boolean;
  eachLeg?: boolean;
}

/** Maps the currently visible Wizard item to recorded files. Dynamic values stay on screen. */
export function sessionItemCues(session: Session, index: number, options: SessionItemCueOptions = {}): CueId[] {
  const item = session.items[index];
  if (!item) return [];
  const stretchKey = item.key.split('~')[0].split(':').at(-1) ?? item.key;
  if (stretchKey === 'warmup-run') return ['warmup-run'];
  if (stretchKey in STRETCH_CUES) return [];
  if (session.type === 'strength') {
    return strengthItemCues(item.key, {
      goal: session.goal ?? 'strength',
      knownWeight: options.knownWeight ?? false,
      warmup: options.warmup,
      setNumber: item.sets.length + 1,
      targetSets: item.targetSets,
      tracking: item.tracking,
    });
  }
  if (session.type === 'jump') return plyometricItemCues(item, options.eachLeg ?? false);
  if (session.type === 'calisthenics') {
    const cue = calisthenicsExerciseCue(item.key);
    return cue ? [cue] : [];
  }
  if (session.type === 'hoops') return basketballItemCues(session, index);
  return [];
}

const STRETCH_CUES = {
  'overhead-arm-pull': {
    ready: 'overhead-arm-pull-ready', first: 'overhead-arm-pull-first', switch: 'overhead-arm-pull-switch', second: 'overhead-arm-pull-second',
  },
  'rear-lunge': {
    ready: 'rear-lunge-ready', first: 'rear-lunge-first', switch: 'rear-lunge-switch', second: 'rear-lunge-second',
  },
  'extend-and-flex': {
    ready: 'extend-and-flex-ready', first: 'extend-and-flex-first', switch: 'extend-and-flex-switch', second: 'extend-and-flex-second',
  },
  'thigh-stretch': {
    ready: 'thigh-stretch-ready', first: 'thigh-stretch-first', switch: 'thigh-stretch-switch', second: 'thigh-stretch-second',
  },
  'single-leg-over': {
    ready: 'single-leg-over-ready', first: 'single-leg-over-first', switch: 'single-leg-over-switch', second: 'single-leg-over-second',
  },
} as const satisfies Readonly<Record<string, Readonly<Record<StretchCuePhase, CueId>>>>;

export type StretchCuePhase = 'ready' | 'first' | 'switch' | 'second';

export function stretchCue(artKey: string, phase: StretchCuePhase): CueId | null {
  const key = artKey.replace(/~(?:cool|recovery)$/, '');
  return STRETCH_CUES[key as keyof typeof STRETCH_CUES]?.[phase] ?? null;
}

const YOGA_POSE_CUES = {
  'yoga-easy-seat': 'yoga-easy-seat',
  'yoga-childs-pose': 'yoga-childs-pose',
  'yoga-cat': 'yoga-cat',
  'yoga-cow': 'yoga-cow',
  'yoga-mountain': 'yoga-mountain',
  'yoga-upward-salute': 'yoga-upward-salute',
  'yoga-forward-fold': 'yoga-standing-forward-fold',
  'yoga-halfway-lift': 'yoga-halfway-lift',
  'yoga-plank': 'yoga-plank',
  'yoga-low-plank': 'yoga-low-plank',
  'yoga-upward-dog': 'yoga-upward-facing-dog',
  'yoga-downward-dog': 'yoga-downward-facing-dog',
  'yoga-low-lunge': 'yoga-runners-pose',
  'yoga-high-lunge': 'yoga-crescent-pose',
  'yoga-warrior-1': 'yoga-warrior-1',
  'yoga-warrior-2': 'yoga-warrior-2',
  'yoga-reverse-warrior': 'yoga-reverse-warrior',
  'yoga-triangle': 'yoga-triangle',
  'yoga-revolved-triangle': 'yoga-revolved-triangle',
  'yoga-chair': 'yoga-chair',
  'yoga-revolved-chair': 'yoga-chair-prayer-twist',
  'yoga-side-angle': 'yoga-extended-side-angle',
  'yoga-side-plank': 'yoga-side-plank',
  'yoga-warrior-3': 'yoga-warrior-3',
  'yoga-standing-splits': 'yoga-standing-splits',
  'yoga-half-moon': 'yoga-half-moon',
  'yoga-tree': 'yoga-tree',
  'yoga-dancer': 'yoga-royal-dancer',
  'yoga-standing-leg-extension': 'yoga-standing-leg-extension',
  'yoga-crane': 'yoga-crane',
  'yoga-seated-twist': 'yoga-seated-twist',
  'yoga-frog': 'yoga-frog',
  'yoga-bridge': 'yoga-bridge',
  'yoga-plow': 'yoga-plow',
  'yoga-shoulder-stand': 'yoga-shoulder-stand',
  'yoga-table': 'yoga-table',
  'yoga-bound-angle': 'yoga-cobbler',
  'yoga-seated-forward-fold': 'yoga-seated-forward-fold',
  'yoga-touch-the-sky': 'yoga-touch-the-sky',
  'yoga-boat': 'yoga-boat',
  'yoga-half-boat': 'yoga-half-boat',
  'yoga-scissor-legs': 'yoga-scissor-legs',
  'yoga-torso-twist-1': 'yoga-torso-twist-1',
  'yoga-torso-twist-2': 'yoga-torso-twist-2',
  'yoga-happy-baby': 'yoga-happy-baby',
  'yoga-corpse': 'yoga-corpse-pose',
} as const satisfies Readonly<Record<string, CueId>>;

export function yogaPoseCue(poseKey: string): CueId | null {
  return YOGA_POSE_CUES[poseKey as keyof typeof YOGA_POSE_CUES] ?? null;
}

export interface YogaCueOptions {
  phase: 'move' | 'hold1' | 'switch' | 'hold2';
  sides: 1 | 2;
  side: 1 | 2;
  includeMoveInstruction?: boolean;
  closingOms?: boolean;
}

export function yogaCues(poseKey: string, options: YogaCueOptions): CueId[] {
  if (options.phase === 'switch') return ['switch-sides'];
  const pose = yogaPoseCue(poseKey);
  if (!pose) return [];
  const side: CueId | null = options.sides === 2 ? (options.side === 1 ? 'yoga-right-side' : 'yoga-left-side') : null;
  const ending: CueId | null = options.closingOms
    ? 'yoga-three-closing-oms'
    : options.phase === 'move' && options.sides === 1 && options.includeMoveInstruction
      ? 'yoga-move-into-position'
      : null;
  return [pose, ...(side ? [side] : []), ...(ending ? [ending] : [])];
}

export type FitnessCueEvent = 'get-set' | 'go' | 'stop' | 'one-minute' | 'thirty-seconds' | 'rest-over' | 'two-miles-stopped';

const FITNESS_CUES: Readonly<Record<FitnessCueEvent, CueId>> = {
  'get-set': 'get-set',
  go: 'go',
  stop: 'stop',
  'one-minute': 'one-minute-remaining',
  'thirty-seconds': 'thirty-seconds-remaining',
  'rest-over': 'test-rest-over',
  'two-miles-stopped': 'two-miles-stopped',
};

export function fitnessCue(event: FitnessCueEvent): CueId {
  return FITNESS_CUES[event];
}

const NUMBER_CUES: Readonly<Record<number, CueId>> = {
  1: 'number-01',
  2: 'number-02',
  3: 'number-03',
  4: 'number-04',
  5: 'number-05',
  6: 'number-06',
  7: 'number-07',
  8: 'number-08',
  9: 'number-09',
  10: 'number-10',
};

export function numberCue(value: number): CueId | null {
  return Number.isInteger(value) ? NUMBER_CUES[value] ?? null : null;
}

/** Protected start countdown. Visual timers still advance on their own three-second wall clock. */
export const START_COUNTDOWN_SEQUENCE = ['number-03', 'number-02', 'number-01', 'go'] as const satisfies readonly CueId[];

/** Protected two-minute-event finish countdown. */
export const FITNESS_EVENT_COUNTDOWN_SEQUENCE = [
  'number-10',
  'number-09',
  'number-08',
  'number-07',
  'number-06',
  'number-05',
  'number-04',
  'number-03',
  'number-02',
  'number-01',
  'stop',
] as const satisfies readonly CueId[];

export function intervalTransitionSequence(next: SegmentKind): CueId[] {
  return ['number-03', 'number-02', 'number-01', intervalSegmentCue(next)];
}

export function fitnessCountdownCue(value: number): CueId[] {
  const cue = numberCue(value);
  return cue ? [cue] : [];
}

export function fitnessCallCue(spoken: string): CueId | null {
  if (spoken === 'One minute remaining') return fitnessCue('one-minute');
  if (spoken === 'Thirty seconds remaining') return fitnessCue('thirty-seconds');
  return numberCue(Number(spoken));
}

const INTERVAL_CUES: Readonly<Record<SegmentKind, CueId>> = {
  warmup: 'warmup-easy',
  sprint: 'sprint',
  rest: 'rest-easy',
  cooldown: 'cooldown-easy',
};

export function intervalSegmentCue(kind: SegmentKind): CueId {
  return INTERVAL_CUES[kind];
}

export function intervalCountdownCue(value: number): CueId | null {
  return value >= 1 && value <= 3 ? numberCue(value) : null;
}

export type RunCueEvent = 'started' | 'reopened' | 'paused' | 'resumed' | 'mile' | 'kilometer';
const RUN_CUES: Readonly<Record<RunCueEvent, CueId>> = {
  started: 'run-started',
  reopened: 'run-resumed',
  paused: 'paused',
  resumed: 'resumed',
  mile: 'mile-complete',
  kilometer: 'kilometer-complete',
};

export function runCue(event: RunCueEvent): CueId {
  return RUN_CUES[event];
}

export function sprintResultCues(underMinute: boolean, newBest: boolean): CueId[] {
  return [...(underMinute ? (['under-a-minute'] as CueId[]) : []), ...(newBest ? (['new-best'] as CueId[]) : [])];
}

const REST_CUES: Readonly<Record<string, CueId>> = {
  'fixed-30': 'rest-30',
  'fixed-60': 'rest-60',
  'fixed-90': 'rest-90',
  'fixed-120': 'rest-120',
  'limit-30': 'rest-up-to-30',
  'limit-60': 'rest-up-to-60',
  'limit-90': 'rest-up-to-90',
  'limit-120': 'rest-up-to-120',
};

export function restCue(seconds: number, programLimit: boolean): CueId | null {
  const rounded = Math.round(seconds);
  return REST_CUES[`${programLimit ? 'limit' : 'fixed'}-${rounded}`] ?? null;
}
