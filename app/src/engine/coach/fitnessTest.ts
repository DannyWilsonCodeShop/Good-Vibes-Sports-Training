/**
 * Fitness_Test flow logic (pure, Requirement 7): wall-clock phases, the persisted in-progress state and its
 * reducer, spoken calls, which scoring to use, and the saved record.
 */
import { scoreTest } from '../testScore';
import type { RunData } from '../run';
import { newRun } from '../run';
import type { AgeGroup, FitnessTestRecord, ScoreSex } from './types';

export const GET_READY_SEC = 10;
export const EVENT_SEC = 120;
export const REST_SEC = 600;
export const RUN_MILES = 2;
export const MAX_REPS = 300;

/** A confirm value must stay distinct from blank and be a whole number from 0 through MAX_REPS. */
export function validRepCount(value: string): boolean {
  const text = value.trim();
  if (!/^\d+$/.test(text)) return false;
  const count = Number(text);
  return Number.isSafeInteger(count) && count >= 0 && count <= MAX_REPS;
}

export const MAX_RUN_MINUTES = 99;
export const MAX_RUN_SECONDS_FIELD = 59;
/**
 * Manual 2-mile time from two digit-only fields. Returns total seconds, or null unless both fields are whole
 * numbers (minutes 0 to 99, seconds 0 to 59) and the total is above zero. Blank is never treated as zero.
 */
export function runEntrySeconds(minutes: string, seconds: string): number | null {
  const m = minutes.trim();
  const s = seconds.trim();
  if (!/^\d{1,2}$/.test(m) || !/^\d{1,2}$/.test(s)) return null;
  const mm = Number(m);
  const ss = Number(s);
  if (mm > MAX_RUN_MINUTES || ss > MAX_RUN_SECONDS_FIELD) return null;
  const total = mm * 60 + ss;
  return total > 0 ? total : null;
}

export type TestKind = FitnessTestRecord['kind'];
export type TestScoring = { ageGroup: AgeGroup; sex: ScoreSex } | null;
export type TestStep = 'intro' | 'pushups' | 'rest1' | 'situps' | 'rest2' | 'run' | 'results';
/** ready = waiting for "Start"; getready = 10 s; active = 2:00; confirm = enter the completed total. */
export type EventPhase = 'ready' | 'getready' | 'active' | 'confirm';
export type RunMode = 'choose' | 'gps' | 'manual';

export interface TestState {
  v: 1;
  id: string;
  kind: TestKind;
  programId?: string;
  startedAt: number;
  step: TestStep;
  phase: EventPhase;
  /** Epoch ms when the current getready/active phase began. */
  phaseStart: number;
  taps: number;
  pushups: number | null;
  situps: number | null;
  /** Epoch ms when the current rest began. */
  restStart: number | null;
  run: { mode: RunMode; startedAt?: number; data?: RunData };
  runSeconds: number | null;
  runSource?: 'gps' | 'manual';
}

export function newTestState(id: string, kind: TestKind, now: number, programId?: string): TestState {
  return {
    v: 1,
    id,
    kind,
    programId,
    startedAt: now,
    step: 'intro',
    phase: 'ready',
    phaseStart: now,
    taps: 0,
    pushups: null,
    situps: null,
    restStart: null,
    run: { mode: 'choose' },
    runSeconds: null,
  };
}

export type TestAction =
  | { type: 'begin' }
  | { type: 'startEvent' }
  | { type: 'tick' }
  | { type: 'tap' }
  | { type: 'undo' }
  | { type: 'confirm'; count: number }
  | { type: 'endRest' }
  | { type: 'chooseRun'; mode: RunMode }
  | { type: 'startGps' }
  | { type: 'gps'; data: RunData }
  | { type: 'setRun'; seconds: number; source: 'gps' | 'manual' };

const clampReps = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(MAX_REPS, Math.floor(n))) : 0);

/** Moves getready → active → confirm by the wall clock. Never moves backward. */
export function advance(s: TestState, now: number): TestState {
  let cur = s;
  if (cur.phase === 'getready' && now - cur.phaseStart >= GET_READY_SEC * 1000) {
    cur = { ...cur, phase: 'active', phaseStart: cur.phaseStart + GET_READY_SEC * 1000 };
  }
  if (cur.phase === 'active' && now - cur.phaseStart >= EVENT_SEC * 1000) {
    cur = { ...cur, phase: 'confirm', phaseStart: cur.phaseStart + EVENT_SEC * 1000 };
  }
  return cur;
}

export function reduce(s: TestState, a: TestAction, now: number): TestState {
  switch (a.type) {
    case 'begin':
      return s.step === 'intro' ? { ...s, step: 'pushups', phase: 'ready', phaseStart: now, taps: 0 } : s;
    case 'startEvent':
      return (s.step === 'pushups' || s.step === 'situps') && s.phase === 'ready' ? { ...s, phase: 'getready', phaseStart: now, taps: 0 } : s;
    case 'tick':
      return advance(s, now);
    case 'tap': {
      const t = advance(s, now);
      return t.phase === 'active' ? { ...t, taps: Math.min(MAX_REPS, t.taps + 1) } : t;
    }
    case 'undo': {
      const t = advance(s, now);
      return t.phase === 'active' ? { ...t, taps: Math.max(0, t.taps - 1) } : t;
    }
    case 'confirm': {
      const count = clampReps(a.count);
      if (s.step === 'pushups' && s.phase === 'confirm') return { ...s, pushups: count, taps: 0, step: 'rest1', restStart: now, phase: 'ready' };
      if (s.step === 'situps' && s.phase === 'confirm') return { ...s, situps: count, taps: 0, step: 'rest2', restStart: now, phase: 'ready' };
      return s;
    }
    case 'endRest':
      if (s.step === 'rest1') return { ...s, step: 'situps', phase: 'ready', phaseStart: now, taps: 0, restStart: null };
      if (s.step === 'rest2') return { ...s, step: 'run', restStart: null, run: { mode: 'choose' } };
      return s;
    case 'chooseRun':
      return s.step === 'run' ? { ...s, run: { mode: a.mode } } : s;
    case 'startGps':
      return s.step === 'run' ? { ...s, run: { mode: 'gps', startedAt: now, data: newRun('mi') } } : s;
    case 'gps':
      return s.step === 'run' && s.run.mode === 'gps' ? { ...s, run: { ...s.run, data: a.data } } : s;
    case 'setRun':
      return s.step === 'run' ? { ...s, runSeconds: Math.max(0, Math.round(a.seconds)), runSource: a.source, step: 'results' } : s;
  }
}

/** Whole seconds left in the getready/active phase (rounded up), or null in other phases. */
export function phaseRemaining(s: TestState, now: number): number | null {
  const len = s.phase === 'getready' ? GET_READY_SEC : s.phase === 'active' ? EVENT_SEC : null;
  if (len === null) return null;
  return Math.min(len, Math.max(0, Math.ceil((len * 1000 - (now - s.phaseStart)) / 1000)));
}

/** Whole seconds left in the rest (rounded up, never below 0). */
export function restRemaining(s: TestState, now: number): number {
  if (s.restStart === null) return REST_SEC;
  return Math.min(REST_SEC, Math.max(0, Math.ceil((REST_SEC * 1000 - (now - s.restStart)) / 1000)));
}

export interface Call {
  say?: string;
  beep?: 'tick' | 'go' | 'done';
}

/**
 * Calls to make when the remaining whole seconds go from `prev` to `cur` inside one phase.
 * Active: "one minute" at 60, "thirty seconds" at 30, then the last ten seconds counted out loud.
 * Get-ready: a tick for each of the last three seconds.
 */
export function callsFor(phase: 'getready' | 'active', prev: number, cur: number): Call[] {
  if (cur >= prev) return [];
  const out: Call[] = [];
  for (let v = prev - 1; v >= cur; v--) {
    if (v <= 0) continue;
    if (phase === 'active') {
      if (v === 60) out.push({ say: 'One minute remaining' });
      else if (v === 30) out.push({ say: 'Thirty seconds remaining' });
      else if (v <= 10) out.push({ say: String(v), beep: v <= 3 ? 'tick' : undefined });
    } else if (v <= 3) {
      out.push({ say: String(v), beep: 'tick' });
    }
  }
  return out;
}

/** Elapsed time when the GPS track reached 2 miles (first two mile splits), else null. */
export function gpsRunSeconds(run: RunData | undefined): number | null {
  if (!run || run.unit !== 'mi' || run.splits.length < RUN_MILES) return null;
  return run.splits[0] + run.splits[1];
}

/**
 * Scoring for a test (Requirement 7.9). Pre-, mid- and post-tests of one program use the scoring stored on that
 * program's pre-test record when there is one; otherwise the profile's scoring. Practice tests use the profile.
 */
export function scoringFor(kind: TestKind, profileScoring: TestScoring | undefined, tests: FitnessTestRecord[], programId?: string): TestScoring {
  if ((kind === 'mid' || kind === 'post') && programId) {
    const pre = tests.find((t) => t.kind === 'pre' && t.programId === programId && t.scoring);
    if (pre) return pre.scoring;
  }
  return profileScoring ?? null;
}

export function buildRecord(s: TestState, scoring: TestScoring, date: string): FitnessTestRecord {
  const raw = { pushups: s.pushups, situps: s.situps, runSeconds: s.runSeconds, runSource: s.runSource };
  const score = scoreTest(raw, scoring);
  const rec: FitnessTestRecord = {
    id: s.id,
    date,
    kind: s.kind,
    raw,
    scoring,
    points: score ? { pushups: score.pushups, situps: score.situps, run: score.run, total: score.total } : null,
  };
  if (s.programId && s.kind !== 'practice') rec.programId = s.programId;
  return rec;
}

// ---- persistence (local storage, per user)
export const testStateKey = (sub: string) => `gv.${sub}.fitnesstest`;

export function loadTestState(sub: string): TestState | null {
  try {
    const raw = localStorage.getItem(testStateKey(sub));
    if (!raw) return null;
    const s = JSON.parse(raw) as TestState;
    return s && s.v === 1 && typeof s.id === 'string' && typeof s.step === 'string' ? s : null;
  } catch {
    return null;
  }
}

export function saveTestState(sub: string, s: TestState | null): void {
  try {
    if (s) localStorage.setItem(testStateKey(sub), JSON.stringify(s));
    else localStorage.removeItem(testStateKey(sub));
  } catch {
    // Storage full or blocked: the test still works for this session.
  }
}
