import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { HOOPS_SECTIONS } from '../data/basketball';
import { CALI_DRILLS } from '../data/calisthenics';
import { EXERCISES, FULL_BODY_STRETCH } from '../data/exercises';
import { JUMP_EXERCISES } from '../data/plyometrics';
import { YOGA_POSES } from '../data/yoga';
import { buildHoops } from '../engine/session';
import type { Session, SessionItem } from '../engine/types';
import {
  basketballDrillCue,
  basketballItemCues,
  basketballSectionCue,
  calisthenicsExerciseCue,
  FITNESS_EVENT_COUNTDOWN_SEQUENCE,
  fitnessCallCue,
  fitnessCountdownCue,
  fitnessCue,
  intervalCountdownCue,
  intervalSegmentCue,
  intervalTransitionSequence,
  isCueId,
  plyometricExerciseCue,
  runCue,
  sessionItemCues,
  sprintResultCues,
  START_COUNTDOWN_SEQUENCE,
  strengthExerciseCue,
  strengthItemCues,
  stretchCue,
  yogaCues,
  yogaPoseCue,
} from './cues';
import { CUE_IDS } from './voiceManifest';

const item = (patch: Partial<SessionItem> & Pick<SessionItem, 'key' | 'name'>): SessionItem => ({
  group: 'Test',
  tracking: 'check',
  targetSets: 1,
  sets: [],
  activeSec: 0,
  ...patch,
});

const session = (type: Session['type'], items: SessionItem[]): Session => ({
  id: `test-${type}`,
  type,
  title: 'Test',
  startedAt: '2027-01-01T00:00:00.000Z',
  items,
});

describe('recorded workout cue mappings', () => {
  it('maps every Strength exercise and composes warm-up, weight, set, and goal cues', () => {
    expect(EXERCISES).toHaveLength(58);
    for (const exercise of EXERCISES) expect(strengthExerciseCue(exercise.id), exercise.id).not.toBeNull();
    expect(strengthItemCues('bench-press', { goal: 'strength', knownWeight: false, setNumber: 1, targetSets: 3, tracking: 'weighted' })).toEqual([
      'strength-bench-press',
      'set-1-of-3',
      'starting-weight',
      'aim-6-8',
    ]);
    expect(strengthItemCues('bench-press', { goal: 'strengthEndurance', knownWeight: true, setNumber: 2, targetSets: 3, tracking: 'weighted' })).toEqual([
      'strength-bench-press',
      'set-2-of-3',
      'weight-shown',
      'aim-8-10',
    ]);
    expect(strengthItemCues('bench-press', { goal: 'endurance', knownWeight: false, warmup: true, tracking: 'weighted' })).toEqual([
      'strength-bench-press',
      'warmup-set',
      'light-weight',
      'does-not-count',
    ]);
  });

  it('maps all six Plyometrics exercises without speaking dynamic reps', () => {
    expect(JUMP_EXERCISES).toHaveLength(6);
    for (const exercise of JUMP_EXERCISES) expect(plyometricExerciseCue(exercise.key), exercise.key).not.toBeNull();
    const jump = session('jump', [item({ key: 'step-ups', name: 'Step Ups', tracking: 'reps', targetSets: 3, targetReps: 25 })]);
    expect(sessionItemCues(jump, 0, { eachLeg: true })).toEqual(['plyo-step-ups', 'set-1-of-3', 'do-reps-shown', 'each-leg']);
  });

  it('maps all 41 non-recovery Calisthenics exercises to their complete recordings', () => {
    const exercises = CALI_DRILLS.filter((drill) => drill.id !== 'recovery').flatMap((drill) => drill.exercises);
    expect(exercises).toHaveLength(41);
    for (const exercise of exercises) expect(calisthenicsExerciseCue(exercise.key), exercise.key).not.toBeNull();
  });

  it('maps all Basketball sections and drills in workout order', () => {
    const hoops = buildHoops({ id: 'hoops', now: new Date('2027-01-01T00:00:00Z') });
    expect(HOOPS_SECTIONS).toHaveLength(12);
    expect(hoops.items).toHaveLength(46);
    for (const section of HOOPS_SECTIONS) expect(basketballSectionCue(section.key), section.key).not.toBeNull();
    for (const drill of hoops.items) expect(basketballDrillCue(drill.key), drill.key).not.toBeNull();
    expect(basketballItemCues(hoops, 0)).toEqual(['hoops-section-01', 'hoops-backwards-ball-waist']);
    const sprintIndex = hoops.items.findIndex((candidate) => candidate.key === 'sprints/seventeens');
    expect(basketballItemCues(hoops, sprintIndex)).toEqual(['hoops-section-06', 'hoops-seventeens', 'set-1-of-3', 'tap-start-ready']);
    const countIndex = hoops.items.findIndex((candidate) => candidate.key === 'shooting/form');
    expect(basketballItemCues(hoops, countIndex)).toContain('count-your-makes');
  });

  it('maps every guided stretch and all four phases', () => {
    const phases = ['ready', 'first', 'switch', 'second'] as const;
    expect(FULL_BODY_STRETCH).toHaveLength(5);
    for (const stretch of FULL_BODY_STRETCH) {
      for (const phase of phases) expect(stretchCue(stretch.art, phase), `${stretch.art}/${phase}`).not.toBeNull();
    }
  });

  it('maps all 46 yoga poses, both sides, move guidance, closing Om, switch, and completion', () => {
    expect(YOGA_POSES).toHaveLength(46);
    for (const pose of YOGA_POSES) {
      expect(yogaPoseCue(pose.key), pose.key).not.toBeNull();
      if (pose.mirror) {
        expect(yogaCues(pose.key, { phase: 'hold1', sides: 2, side: 1 })).toEqual([yogaPoseCue(pose.key), 'yoga-right-side']);
        expect(yogaCues(pose.key, { phase: 'hold2', sides: 2, side: 2 })).toEqual([yogaPoseCue(pose.key), 'yoga-left-side']);
      }
    }
    expect(yogaCues('yoga-easy-seat', { phase: 'move', sides: 1, side: 1, includeMoveInstruction: true })).toEqual([
      'yoga-easy-seat',
      'yoga-move-into-position',
    ]);
    expect(yogaCues('yoga-easy-seat', { phase: 'move', sides: 1, side: 1, closingOms: true })).toEqual([
      'yoga-easy-seat',
      'yoga-three-closing-oms',
    ]);
    expect(yogaCues('yoga-tree', { phase: 'switch', sides: 2, side: 2 })).toEqual(['switch-sides']);
    expect(isCueId('flow-complete')).toBe(true);
  });

  it('maps every fitness-test, interval, normal-run, and sprint event', () => {
    expect([
      fitnessCue('get-set'),
      fitnessCue('go'),
      fitnessCue('stop'),
      fitnessCue('one-minute'),
      fitnessCue('thirty-seconds'),
      fitnessCue('rest-over'),
      fitnessCue('two-miles-stopped'),
    ]).toEqual(['get-set', 'go', 'stop', 'one-minute-remaining', 'thirty-seconds-remaining', 'test-rest-over', 'two-miles-stopped']);
    expect(Array.from({ length: 10 }, (_, index) => fitnessCountdownCue(10 - index)[0])).toEqual([
      'number-10', 'number-09', 'number-08', 'number-07', 'number-06', 'number-05', 'number-04', 'number-03', 'number-02', 'number-01',
    ]);
    expect(fitnessCallCue('One minute remaining')).toBe('one-minute-remaining');
    expect(['warmup', 'sprint', 'rest', 'cooldown'].map((kind) => intervalSegmentCue(kind as 'warmup' | 'sprint' | 'rest' | 'cooldown'))).toEqual([
      'warmup-easy', 'sprint', 'rest-easy', 'cooldown-easy',
    ]);
    expect([3, 2, 1].map(intervalCountdownCue)).toEqual(['number-03', 'number-02', 'number-01']);
    expect(START_COUNTDOWN_SEQUENCE).toEqual(['number-03', 'number-02', 'number-01', 'go']);
    expect(intervalTransitionSequence('sprint')).toEqual(['number-03', 'number-02', 'number-01', 'sprint']);
    expect(FITNESS_EVENT_COUNTDOWN_SEQUENCE).toEqual([
      'number-10', 'number-09', 'number-08', 'number-07', 'number-06', 'number-05', 'number-04', 'number-03', 'number-02', 'number-01', 'stop',
    ]);
    expect(['started', 'reopened', 'paused', 'resumed', 'mile', 'kilometer'].map((event) => runCue(event as Parameters<typeof runCue>[0]))).toEqual([
      'run-started', 'run-resumed', 'paused', 'resumed', 'mile-complete', 'kilometer-complete',
    ]);
    expect(sprintResultCues(true, true)).toEqual(['under-a-minute', 'new-best']);
  });
});

describe('SessionItem recorded-cue coverage property', () => {
  it('every valid data item maps only to existing CueIds', () => {
    const strengthItems = EXERCISES.map((exercise) => ({
      workout: { ...session('strength', [item({ key: exercise.id, name: exercise.name, tracking: exercise.tracking, targetSets: 3 })]), goal: 'strength' as const },
      index: 0,
      options: { knownWeight: exercise.tracking === 'weighted' },
    }));
    const jumpItems = JUMP_EXERCISES.map((exercise) => ({
      workout: session('jump', [item({ key: exercise.key, name: exercise.name, tracking: 'reps', targetSets: 3, targetReps: 20 })]),
      index: 0,
      options: { eachLeg: !!exercise.eachLeg },
    }));
    const hoops = buildHoops({ id: 'property-hoops', now: new Date('2027-01-01T00:00:00Z') });
    const hoopsItems = hoops.items.map((_, index) => ({ workout: hoops, index, options: {} }));
    const caliItems = CALI_DRILLS.flatMap((drill) =>
      drill.exercises.map((exercise) => ({
        workout: session('calisthenics', [item({ key: exercise.key, name: exercise.name, tracking: drill.id === 'recovery' ? 'check' : 'bodyweight' })]),
        index: 0,
        options: {},
      })),
    );
    const samples = [...strengthItems, ...jumpItems, ...hoopsItems, ...caliItems];

    fc.assert(
      fc.property(fc.constantFrom(...samples), ({ workout, index, options }) => {
        const mapped = sessionItemCues(workout, index, options);
        expect(mapped.every((cue) => (CUE_IDS as readonly string[]).includes(cue))).toBe(true);
      }),
      { numRuns: 200 },
    );
  });
});
