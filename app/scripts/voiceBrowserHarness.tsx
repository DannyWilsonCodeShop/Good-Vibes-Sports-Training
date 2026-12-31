import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  basketballItemCues,
  calisthenicsExerciseCue,
  fitnessCountdownCue,
  intervalCountdownCue,
  intervalSegmentCue,
  plyometricItemCues,
  runCue,
  sessionItemCues,
  stretchCue,
  yogaCues,
} from '../src/coach/cues';
import { needsStretchGate } from '../src/engine/pause';
import { buildHoops } from '../src/engine/session';
import type { Session, SessionItem } from '../src/engine/types';
import '../src/styles.css';

class MockAudio {
  static instances: MockAudio[] = [];
  static played: string[] = [];
  static hold = false;

  preload = '';
  src = '';
  currentTime = 0;
  pauseCalls = 0;
  loadCalls = 0;
  private listeners = new Map<string, Set<EventListener>>();

  constructor() {
    MockAudio.instances.push(this);
  }

  static reset() {
    MockAudio.instances = [];
    MockAudio.played = [];
    MockAudio.hold = false;
  }

  load() {
    this.loadCalls++;
  }

  pause() {
    this.pauseCalls++;
  }

  removeAttribute(name: string) {
    if (name === 'src') this.src = '';
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    const callback = typeof listener === 'function' ? listener : listener.handleEvent.bind(listener);
    const listeners = this.listeners.get(type) ?? new Set<EventListener>();
    listeners.add(callback);
    this.listeners.set(type, listeners);
  }

  removeEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    const callback = typeof listener === 'function' ? listener : listener.handleEvent.bind(listener);
    this.listeners.get(type)?.delete(callback);
  }

  play() {
    MockAudio.played.push(this.src);
    if (!MockAudio.hold) queueMicrotask(() => this.emit('ended'));
    return Promise.resolve();
  }

  emit(type: 'ended' | 'error') {
    for (const listener of [...(this.listeners.get(type) ?? [])]) listener({ type } as Event);
  }
}

window.Audio = MockAudio as unknown as typeof Audio;

function assertEqual(actual: unknown, expected: unknown, label: string) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function assert(condition: unknown, label: string) {
  if (!condition) throw new Error(label);
}

async function flushPromises() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

function testItem(patch: Partial<SessionItem> & Pick<SessionItem, 'key' | 'name'>): SessionItem {
  return {
    group: 'Test',
    tracking: 'check',
    targetSets: 1,
    sets: [],
    activeSec: 0,
    ...patch,
  };
}

async function runChecks() {
  const player = await import('../src/coach/recordedAudio');
  const strength: Session = {
    id: 'strength',
    type: 'strength',
    title: 'Push Day',
    startedAt: new Date().toISOString(),
    goal: 'strength',
    items: [testItem({ key: 'bench-press', name: 'Bench Press', group: 'Chest', tracking: 'weighted', targetSets: 3 })],
  };
  const strengthCues = sessionItemCues(strength, 0, { knownWeight: false });
  assertEqual(strengthCues, ['strength-bench-press', 'set-1-of-3', 'starting-weight', 'aim-6-8'], 'Strength sequence');

  MockAudio.reset();
  MockAudio.hold = true;
  const strengthPlayback = player.playSequence(strengthCues);
  await flushPromises();
  for (let index = 0; index < strengthCues.length; index++) {
    assertEqual(MockAudio.played.length, index + 1, `Strength played count at clip ${index + 1}`);
    assertEqual(
      MockAudio.instances.filter((audio) => audio.preload === 'auto').length,
      index < strengthCues.length - 1 ? 1 : 0,
      `Strength next preload count at clip ${index + 1}`,
    );
    assertEqual(MockAudio.instances.length, Math.min(index + 2, strengthCues.length), `Strength allocated media at clip ${index + 1}`);
    MockAudio.instances[index].emit('ended');
    await flushPromises();
  }
  assertEqual((await strengthPlayback).status, 'ended', 'Strength playback');
  assertEqual(
    MockAudio.played,
    strengthCues.map((id) => `/audio/coach/${id.startsWith('strength-') ? 'strength-plyometrics' : 'core'}/${id}.m4a`),
    'Strength playback order',
  );

  const warmupDone = testItem({
    key: 'warmup-run',
    name: 'Warm-up run',
    sets: [{ weight: 0, reps: 1, at: new Date().toISOString() }],
  });
  const firstStretch = testItem({ key: 'overhead-arm-pull', name: 'Overhead arm pull' });
  const stretchSession: Session = {
    id: 'stretch',
    type: 'calisthenics',
    title: 'Warm-up and stretch',
    startedAt: new Date().toISOString(),
    items: [warmupDone, firstStretch],
  };
  assertEqual(sessionItemCues({ ...stretchSession, items: [testItem({ key: 'warmup-run', name: 'Warm-up run' })] }, 0), ['warmup-run'], 'Warm-up run cue');
  assert(needsStretchGate(stretchSession), 'Warm-up run must lead to the stretch gate');
  assertEqual(
    ['ready', 'first', 'switch', 'second'].map((phase) => stretchCue('overhead-arm-pull', phase as 'ready' | 'first' | 'switch' | 'second')),
    ['overhead-arm-pull-ready', 'overhead-arm-pull-first', 'overhead-arm-pull-switch', 'overhead-arm-pull-second'],
    'Stretch phases',
  );

  const yogaSequence = [
    ...yogaCues('yoga-tree', { phase: 'hold1', sides: 2, side: 1 }),
    ...yogaCues('yoga-tree', { phase: 'switch', sides: 2, side: 2 }),
    ...yogaCues('yoga-tree', { phase: 'hold2', sides: 2, side: 2 }),
    'flow-complete',
  ];
  assertEqual(
    yogaSequence,
    ['yoga-tree', 'yoga-right-side', 'switch-sides', 'yoga-tree', 'yoga-left-side', 'flow-complete'],
    'Yoga pose, sides, switch, and completion',
  );

  assertEqual(
    ['started', 'mile', 'paused', 'resumed'].map((event) => runCue(event as 'started' | 'mile' | 'paused' | 'resumed')),
    ['run-started', 'mile-complete', 'paused', 'resumed'],
    'Run start, mile, pause, and resume',
  );
  assertEqual(
    ['warmup', 'sprint', 'rest', 'cooldown'].map((kind) => intervalSegmentCue(kind as 'warmup' | 'sprint' | 'rest' | 'cooldown')),
    ['warmup-easy', 'sprint', 'rest-easy', 'cooldown-easy'],
    'Interval parts',
  );
  assertEqual([3, 2, 1].map(intervalCountdownCue), ['number-03', 'number-02', 'number-01'], 'Interval countdown');
  assertEqual(
    Array.from({ length: 10 }, (_, index) => fitnessCountdownCue(10 - index)[0]),
    ['number-10', 'number-09', 'number-08', 'number-07', 'number-06', 'number-05', 'number-04', 'number-03', 'number-02', 'number-01'],
    'Fitness test countdown',
  );

  const hoops = buildHoops({ id: 'hoops', now: new Date() });
  assertEqual(basketballItemCues(hoops, 0), ['hoops-section-01', 'hoops-backwards-ball-waist'], 'Basketball section and drill');
  assertEqual(calisthenicsExerciseCue('prep:bend-and-reach'), 'cali-bend-and-reach', 'Calisthenics cue');
  assertEqual(
    plyometricItemCues(testItem({ key: 'step-ups', name: 'Step Ups', tracking: 'reps', targetSets: 3 }), true),
    ['plyo-step-ups', 'set-1-of-3', 'do-reps-shown', 'each-leg'],
    'Plyometrics cue',
  );

  MockAudio.reset();
  MockAudio.hold = true;
  const pending = player.playSequence(['go', 'done']);
  await flushPromises();
  const pauseMedia = [...MockAudio.instances];
  const stopped = player.stopRecordedCoach();
  const stoppedSequence = await pending;
  assertEqual(stopped.status, 'stopped', 'Pause stop command');
  assertEqual(stoppedSequence.status, 'stopped', 'Pause sequence cancellation');
  assert(pauseMedia.every((audio) => audio.pauseCalls > 0), 'Pause must stop current and queued media');

  MockAudio.reset();
  const resumed = await player.playCue('resumed');
  assertEqual(resumed.status, 'ended', 'Resume playback');
  assertEqual(MockAudio.played, ['/audio/coach/core/resumed.m4a'], 'Resume says only resumed');

  MockAudio.reset();
  MockAudio.hold = true;
  const oldWorkout = player.playSequence(['get-ready', 'go']);
  await flushPromises();
  const oldCurrent = MockAudio.instances[0];
  const newWorkout = player.playCue('starting-workout');
  assertEqual((await oldWorkout).status, 'superseded', 'New workout supersedes old cues');
  await flushPromises();
  assert(oldCurrent.pauseCalls > 0, 'New workout must stop the old current cue');
  MockAudio.instances.at(-1)?.emit('ended');
  assertEqual((await newWorkout).status, 'ended', 'New workout playback');
  assertEqual(
    MockAudio.played,
    ['/audio/coach/core/get-ready.m4a', '/audio/coach/core/starting-workout.m4a'],
    'New workout flushes the queued old cue',
  );
  MockAudio.hold = false;

  return {
    checks: [
      'strength-sequence-and-preload',
      'warmup-stretch-gate-and-four-phases',
      'yoga-sides-switch-complete',
      'run-events',
      'interval-parts-and-countdown',
      'fitness-test-countdown',
      'basketball-section-and-drill',
      'calisthenics',
      'plyometrics',
      'pause-stops-current-and-queued',
      'resume-only-resumed',
      'new-workout-flushes-old',
    ],
  };
}

function Harness() {
  const [status, setStatus] = useState<'ready' | 'running' | 'passed' | 'failed'>('ready');
  const [result, setResult] = useState('');

  async function run() {
    setStatus('running');
    try {
      const summary = await runChecks();
      setResult(JSON.stringify(summary));
      setStatus('passed');
    } catch (error) {
      setResult(error instanceof Error ? error.stack ?? error.message : String(error));
      setStatus('failed');
      throw error;
    }
  }

  return (
    <main style={{ minHeight: '100dvh', boxSizing: 'border-box', display: 'grid', placeItems: 'center', padding: 20 }}>
      <div className="card" style={{ width: '100%', maxWidth: 340, textAlign: 'center', margin: 0 }}>
        <h1 style={{ fontSize: '1.5rem' }}>Recorded coach check</h1>
        <button className="primary" data-testid="run" disabled={status === 'running'} onClick={run}>Run browser checks</button>
        <p data-testid="status" data-status={status} className={status === 'failed' ? 'danger' : 'done-text'}>{status}</p>
        <output data-testid="result" style={{ display: 'none' }}>{result}</output>
      </div>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<Harness />);
