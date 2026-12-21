/** Basketball Camp Routine (YMCA), from "Basketball Camp Routine and 5 day PT training.pdf". L = left, R = right. */

/** How a drill is logged. check: tap Done. seconds: enter a time. count: enter a number (makes/shots). */
export type DrillLog = 'check' | 'seconds' | 'count';

export interface Drill {
  key: string;
  name: string;
  detail?: string;
  log?: DrillLog;
  /** Number of times to log it (sprint sets). Defaults to 1. */
  sets?: number;
}

export interface HoopsSection {
  key: string;
  name: string;
  details?: string[];
  drills: Drill[];
}

const d = (key: string, name: string, extra: Partial<Drill> = {}): Drill => ({ key, name, ...extra });

export const HOOPS_SECTIONS: HoopsSection[] = [
  {
    key: 'warmup',
    name: 'Warmup',
    drills: [
      d('bw-waist', 'Backwards walk: ball around waist', { detail: 'Clockwise, then counter clockwise' }),
      d('bw-head', 'Backwards walk: ball around head', { detail: 'Clockwise, then counter clockwise' }),
      d('bw-behind', 'Backwards walk: dribble behind back'),
      d('bw-legs', 'Backwards walk: dribble between legs'),
      d('lunges', 'Lunges down and back'),
    ],
  },
  {
    key: 'ball-handling',
    name: 'Ball Handling',
    drills: [
      d('down-r-back-l', 'Down R, back L 5x', { detail: 'Speed' }),
      d('crossover', 'Crossover', { detail: 'L to R, R to L' }),
      d('between-cross', '1 bounce, between leg cross'),
      d('behind-back', '1 bounce, behind back'),
      d('in-out', 'In & Out', { detail: 'With step footwork' }),
      d('protective', 'Protective dribble', { detail: 'Down R, back L' }),
      d('spin', '2 dribble spin', { detail: 'Top foot spin back' }),
      d('combo', 'Fun combo', { detail: 'In & Out, between legs, behind back, spin' }),
    ],
  },
  {
    key: 'stretch-1',
    name: 'Stretch Part 1 (stand)',
    drills: [
      d('arm-circles', 'Arm circles', { detail: 'Front and back' }),
      d('elastic', 'Elastic stretch', { detail: 'Swing arms L over R, R over L' }),
      d('shoulder', 'Shoulder stretch'),
      d('tricep', 'Tricep stretch'),
      d('toe-touch', 'Toe touch hold', { detail: 'Go slow down and up' }),
    ],
  },
  {
    key: 'stretch-2',
    name: 'Stretch Part 2 (wall)',
    drills: [
      d('wall-shoulder', 'L/R shoulder'),
      d('wall-ankle', 'L/R toes up, ankle/achilles'),
      d('wall-quad', 'L/R quad'),
      d('wall-calf', 'Calf raises'),
      d('wall-tib', 'Front tib raises'),
    ],
  },
  {
    key: 'stretch-3',
    name: 'Stretch Part 3 (floor)',
    drills: [
      d('runners', 'L/R runners stretch'),
      d('wrist', 'Wrist stretch', { detail: 'Palm up, then palm down' }),
      d('cat', 'Cat stretch', { detail: 'L, R, center' }),
      d('toe-reach', 'Seated, legs out, toe reach'),
      d('r-flat', 'R leg flat, L over R'),
      d('l-flat', 'L leg flat, R over L'),
      d('butterfly', 'Butterfly', { detail: '2 x 15 seconds' }),
    ],
  },
  {
    key: 'sprints',
    name: 'Sprints',
    details: ['Timed run. Goal: 60 seconds.', "It's for their benefit: become ELITE and never get tired."],
    drills: [
      d('seventeens', '17s', {
        detail: 'Run sideways the width of the court, touching the line 17 times. Enter the time. Do 3 to 5 sets.',
        log: 'seconds',
        sets: 3,
      }),
    ],
  },
  {
    key: 'defense',
    name: 'Defense',
    details: [
      'BALL PRESSURE!',
      'MOVE FEET to cut off the ball handler by stepping on the line. Force them to turn. DO NOT REACH!',
      'Ball is live to score once they reach the opposite 3PT line.',
    ],
    drills: [
      d('full-court', 'Full court offense/defense', {
        detail: 'Boundaries between the free throw line and out of bounds. Foot on the line.',
      }),
    ],
  },
  {
    key: 'passing',
    name: 'Passing',
    details: ['Baseline to half court and back.', "Pass it ahead to where the man is going, not where he is."],
    drills: [d('chest-pass', 'Chest pass'), d('overhead-pass', 'Overhead pass'), d('bounce-pass', 'Bounce pass')],
  },
  {
    key: 'box-out',
    name: 'Box Out & Rebound',
    drills: [
      d('contest-box', 'Contest & box out', {
        detail: 'Contest with a high hand, then turn, put your butt on the shooter and DRIVE them away from the basket.',
      }),
      d('rebound', 'Rebound', { detail: 'Throw it off the glass. ATTACK THE GLASS and go get it. Do not wait for the ball.' }),
      d('put-together', 'Put it together', { detail: 'Contest the shot, box out, attack the rebound.' }),
    ],
  },
  {
    key: 'layups',
    name: 'Layups',
    details: ['Correct footwork!', 'Shoot with L on the left side, R on the right side.'],
    drills: [
      d('r-attack', 'R hand: 1 dribble attack & finish', { detail: 'From the 3PT line' }),
      d('r-layup', 'R hand layup', { detail: 'R hand dribble, R foot, L foot, R hand layup' }),
      d('l-attack', 'L hand: 1 dribble attack & finish', { detail: 'From the 3PT line' }),
      d('l-layup', 'L hand layup', { detail: 'L hand dribble, L foot, R foot, L hand layup' }),
    ],
  },
  {
    key: 'shooting',
    name: 'Shooting',
    drills: [
      d('form', 'Form shooting', { detail: 'Make 25+ (depends on time and players). Enter makes.', log: 'count' }),
      d('bank', 'Form bank shots (L/R block)', { detail: 'Shoot 15-25. Enter makes.', log: 'count' }),
      d('pull-up', 'Top of key 1 dribble pull up', { detail: 'Alternate going L and going R' }),
    ],
  },
  {
    key: 'fun',
    name: 'Competitive Fun',
    details: ["Have them DO what we worked on. This is not a relaxed open gym."],
    drills: [d('game', 'King of the Hill 1v1, or 3v3 / 4v4 / 5v5', { detail: 'Depends on how many players' })],
  },
];

export const COACHING_KEYS = [
  'Everyone is learning, so they will mess up. Correct them, but only speak positively, with love.',
  'Negative words can crush their confidence.',
  'Emphasize fun.',
  'Emphasize working hard and pushing through challenges.',
  'Emphasize teamwork and family.',
];
