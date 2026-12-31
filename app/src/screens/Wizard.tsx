import { useEffect, useMemo, useRef, useState } from 'react';
import { beep, unlockAudio, type BeepKind } from '../coach/audio';
import { restCue, sessionItemCues, START_COUNTDOWN_SEQUENCE, strengthSetupCues } from '../coach/cues';
import { playCue, playSequence, stopRecordedCoach } from '../coach/recordedAudio';
import type { CueId } from '../coach/voiceManifest';
import { ExerciseArt, artKey } from '../components/ExerciseArt';
import { SprintTimer } from './SprintTimer';
import { StretchGuide } from './StretchGuide';
import { STRETCH_BY_KEY } from '../data/exercises';
import { CALI_DEFAULT_REPS, CALI_MAX_REPS, caliExerciseForKey, groupLabel } from '../data/calisthenics';
import { CaliExerciseInfo, InfoButton } from '../components/InfoSheet';
import { COACHING_KEYS, HOOPS_SECTIONS } from '../data/basketball';
import { EXERCISE_BY_ID } from '../data/exercises';
import { JUMP_EXERCISES } from '../data/plyometrics';
import { breakAfterLog } from '../engine/breaks';
import { effectiveNow, isPaused, needsStretchGate, pauseSession, restLeftSec, resumeSession } from '../engine/pause';
import { WARMUP_REPS, bestWorkingWeight, levelUpFor, recommendAfter, startFor, suggestedWeight, warmupWeight } from '../engine/session';
import type { LoggedSet, Session, SessionItem } from '../engine/types';
import {
  currentIndex,
  doNow,
  isComplete,
  lastLogged,
  liveActiveSec,
  logSet,
  logWarmup,
  needsWarmup,
  setsLeft,
  skip,
  totalSets,
  undoLastSet,
  upcoming,
} from '../engine/wizard';
import { GOALS, STEP, classify, perSide, type GoalId, type Recommendation, type RepRange, type Unit } from '../engine/weightEngine';
import { fmtClock, fmtDayShort } from '../format';
import { endTimer, showTimer } from '../liveActivity';
import { MusicBar } from '../music/MusicBar';
import { cancelRestReminder, scheduleRestReminder, setKeepAwake, tapHaptic } from '../native';
import type { AppData } from '../store';

const greeted = new Set<string>();

export function useNow(ms = 1000): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export interface Coach {
  cue: (id: CueId) => void;
  sequence: (ids: readonly CueId[]) => void;
  stop: () => void;
  tone: (kind: BeepKind) => void;
}

/** The recorded coach and beeps. Both are silent while the workout is paused. */
export function useCoach(data: AppData, paused = false): Coach {
  const { voice, beeps } = data.settings;
  return {
    cue: (id) => {
      if (voice) void playCue(id);
    },
    sequence: (ids) => {
      if (voice && ids.length) void playSequence(ids);
    },
    stop: stopRecordedCoach,
    tone: (kind) => {
      if (beeps && !paused) beep(kind);
    },
  };
}

interface Props {
  data: AppData;
  session: Session;
  onFinish: () => void;
  onDiscard: () => void;
  onHide: () => void;
  onProgress: (key: string) => void;
}

export function Wizard({ data, session, onFinish, onDiscard, onHide, onProgress }: Props) {
  const realNow = useNow(250);
  const paused = isPaused(session);
  // Every clock on this screen reads this time, so they all stand still while paused.
  const now = effectiveNow(session, realNow);
  const coach = useCoach(data, paused);
  const [sheet, setSheet] = useState<'list' | 'exit' | null>(null);
  const update = (s: Session) => data.setActive(s);
  // Back: undo the last tap (log, skip, do now). Kept in memory for this workout screen.
  const history = useRef<Session[]>([]);
  const commit = (next: Session) => {
    history.current = [...history.current.slice(-30), session];
    update(next);
  };
  useEffect(() => {
    document.body.classList.add('no-scroll');
    return () => document.body.classList.remove('no-scroll');
  }, []);
  const idx = currentIndex(session);
  const item = idx === -1 ? null : session.items[idx];
  const total = totalSets(session);
  const done = total - setsLeft(session);
  const clock = item ? liveActiveSec(session, idx, now) : (now - Date.parse(session.startedAt)) / 1000;
  const soundOn = data.settings.voice || data.settings.beeps;

  const intro = (s: Session, index = currentIndex(s)): CueId[] => {
    if (index === -1) return [];
    if (index === currentIndex(s) && needsStretchGate(s)) return ['ready-for-stretches'];
    const current = s.items[index];
    const suggested = suggestedWeight(data.sessions, s, index).weight;
    const jump = s.type === 'jump' ? JUMP_EXERCISES.find((exercise) => exercise.key === current?.key) : undefined;
    return sessionItemCues(s, index, {
      knownWeight: suggested !== null,
      warmup: !!current && needsWarmup(s, current),
      eachLeg: !!jump?.eachLeg,
    });
  };
  const announce = (s: Session, prefix: readonly CueId[] = []) => {
    if (currentIndex(s) === -1) {
      coach.tone('done');
      coach.sequence([...prefix, 'all-sets-done']);
    } else coach.sequence([...prefix, ...intro(s)]);
  };

  // Screen awake + opening call-out (once per workout screen, even if React re-runs effects).
  // Defer the call-out one task so StrictMode's development-only setup/cleanup probe cancels the
  // probe instead of cancelling the real sequence before its first clip can start.
  const opened = useRef(false);
  useEffect(() => {
    setKeepAwake(true);
    const opening = setTimeout(() => {
      if (!session.rest && !opened.current && !paused) {
        opened.current = true;
        const resumed = session.items.some((candidate) => candidate.sets.length > 0) || greeted.has(session.id);
        greeted.add(session.id);
        // Reopening or resuming confirms the resume only. A newly started workout introduces its current item.
        coach.sequence(resumed ? ['resuming-workout'] : ['starting-workout', ...intro(session)]);
      }
    }, 0);
    return () => {
      clearTimeout(opening);
      setKeepAwake(false);
      coach.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Break countdown: "10 seconds", 3-2-1 beeps, then "Go" with the next set.
  const lastCue = useRef<number | null>(null);
  const rest = session.rest;
  const remaining = rest ? Math.max(0, Math.ceil((rest.until - now) / 1000)) : 0;
  useEffect(() => {
    if (!rest) {
      lastCue.current = null;
      return;
    }
    if (paused) return;
    if (remaining <= 0) {
      const next = { ...session, rest: undefined };
      update(next);
      cancelRestReminder();
      coach.tone('go');
      announce(next, ['rest-over', 'go']);
      return;
    }
    if (remaining !== lastCue.current) {
      lastCue.current = remaining;
      if (remaining === 10 && rest.total > 15) coach.cue('ten-seconds');
      if (remaining <= 3) coach.tone('tick');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining, rest?.until, paused]);

  // Lock Screen / Dynamic Island timer: countdown during a break, time on the exercise otherwise.
  useEffect(() => {
    if (!item) {
      endTimer();
      return;
    }
    const setText = item.targetSets > 1 ? `Set ${item.sets.length + 1} of ${item.targetSets}` : groupLabel(item.group);
    if (paused) {
      // The Lock Screen shows the word Paused instead of a running clock (mode "paused", VybeTimerLiveActivity.swift).
      showTimer({ workout: session.title, title: 'Paused', detail: item.name, mode: 'paused', start: session.paused?.at ?? Date.now() });
    } else if (rest) {
      showTimer({ workout: session.title, title: rest.setup ? 'Get set up' : 'Rest', detail: `Next: ${item.name} · ${setText}`, mode: 'rest', start: rest.until - rest.total * 1000, end: rest.until });
    } else if (session.timer) {
      showTimer({ workout: session.title, title: item.name, detail: setText, mode: 'exercise', start: session.timer.since - item.activeSec * 1000 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, item?.sets.length, rest?.until, session.timer?.since, paused]);
  useEffect(() => () => endTimer(), []);

  // What to load for an item: the warm-up weight while a warm-up is pending, else the suggested working weight.
  function loadFor(s: Session, i: number): { weight: number | null; unit: Unit; warmup: boolean } {
    const it = s.items[i];
    const unit = s.unit ?? data.settings.unit;
    if (!it || it.tracking !== 'weighted') return { weight: null, unit, warmup: false };
    if (needsWarmup(s, it)) return { weight: warmupWeight(startFor(data.sessions, it.key, s.goal ?? 'strength', unit).weight ?? null, unit), unit, warmup: true };
    return { weight: suggestedWeight(data.sessions, s, i).weight, unit, warmup: false };
  }

  // Previous best working weight per exercise and goal, from saved workouts only. Computed once per key.
  const prevBests = useMemo(() => new Map<string, number | null>(), [data.sessions]);
  function prevBestFor(key: string, goal: GoalId, unit: Unit): number | null {
    const k = `${key}|${goal}|${unit}`;
    if (!prevBests.has(k)) prevBests.set(k, bestWorkingWeight(data.sessions, key, goal, unit));
    return prevBests.get(k) ?? null;
  }
  const [levelUp, setLevelUp] = useState<{ n: number; name: string; from: number; to: number; unit: Unit } | null>(null);
  useEffect(() => {
    if (!levelUp) return;
    const t = setTimeout(() => setLevelUp(null), 2000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levelUp?.n]);

  function onLog(set: Omit<LoggedSet, 'at'>) {
    unlockAudio();
    tapHaptic();
    const t = Date.now();
    let next: Session = { ...logSet(session, set, t), rest: undefined };
    // Level up stays visual; the recording never speaks the changing exercise name or weight.
    let lead: CueId[] = [];
    const cur = session.items[idx];
    if (session.type === 'strength' && cur && cur.tracking === 'weighted') {
      const goal = session.goal ?? 'strength';
      const unit = session.unit ?? data.settings.unit;
      const lu = levelUpFor(prevBestFor(cur.key, goal, unit), set, goal);
      if (lu && !cur.levelUp) {
        next = { ...next, items: next.items.map((it, i) => (i === idx ? { ...it, levelUp: lu } : it)) };
        lead = ['level-up'];
        coach.tone('done');
        setLevelUp({ n: t, name: cur.name, from: lu.from, to: lu.to, unit });
      }
    }
    const ni = currentIndex(next);
    const brk = breakAfterLog(session, idx, ni, data.settings.restSec);
    const restSec = brk.sec;
    const program = brk.kind === 'program';
    const setup = brk.kind === 'setup';
    if (brk.kind !== 'none') {
      next.rest = { until: t + restSec * 1000, total: restSec, program, ...(setup ? { setup: true } : {}) };
      if (setup) {
        const load = loadFor(next, ni);
        coach.sequence([...lead, ...strengthSetupCues(next.items[ni], next.goal ?? 'strength', load.weight !== null, load.warmup)]);
      } else {
        const rest = restCue(restSec, program);
        coach.sequence([...lead, ...(rest ? [rest] : [])]);
      }
      scheduleRestReminder(restSec, next.items[ni].name);
    } else {
      cancelRestReminder();
      if (ni === -1) {
        coach.tone('done');
        coach.sequence([...lead, 'all-sets-done']);
      } else {
        const noRest = session.type === 'jump' && ni !== idx ? (['no-rest', 'next'] as CueId[]) : [];
        coach.sequence([...lead, ...noRest, ...intro(next, ni)]);
      }
    }
    commit(next);
  }

  // Warm-up set (not counted). Logging or skipping it goes straight to the first working set, no break.
  function onWarmup(set: Omit<LoggedSet, 'at'>) {
    unlockAudio();
    tapHaptic();
    const next: Session = { ...logWarmup(session, set, Date.now()), rest: undefined };
    coach.sequence(intro(next));
    commit(next);
  }

  function onSkip() {
    unlockAudio();
    cancelRestReminder();
    const next: Session = { ...skip(session, Date.now()), rest: undefined };
    if (currentIndex(next) === -1) announce(next, ['skipped-for-now']);
    else coach.sequence(['skipped-for-now', 'next', ...intro(next)]);
    commit(next);
  }

  const canBack = history.current.length > 0 || !!lastLogged(session);
  function onBack() {
    unlockAudio();
    cancelRestReminder();
    const prev = history.current.pop();
    const next = prev ? { ...prev, rest: undefined } : { ...undoLastSet(session, Date.now()), rest: undefined };
    update(next);
    coach.sequence(['back', ...intro(next)]);
  }

  function endRest(extraSec?: number) {
    unlockAudio();
    if (!rest) return;
    if (extraSec) {
      const until = Math.max(rest.until, Date.now()) + extraSec * 1000;
      update({ ...session, rest: { ...rest, until, total: rest.total + extraSec } });
      scheduleRestReminder(Math.round((until - Date.now()) / 1000), item?.name ?? 'next set');
      coach.cue('plus-thirty-seconds');
      return;
    }
    const next = { ...session, rest: undefined };
    update(next);
    cancelRestReminder();
    coach.tone('go');
    announce(next, ['go']);
  }

  function toggleSound() {
    const on = !soundOn;
    if (!on) coach.stop();
    else unlockAudio();
    data.setSettings({ ...data.settings, voice: on, beeps: on });
  }

  // Pause cancels the complete prior sequence. Resume confirms only the resumed state.
  function onPause() {
    tapHaptic();
    coach.stop();
    coach.cue('paused');
    cancelRestReminder();
    update(pauseSession(session, Date.now()));
  }
  function onResume() {
    unlockAudio();
    tapHaptic();
    const t = Date.now();
    const next = resumeSession(session, t);
    update(next);
    coach.cue('resumed');
    const ni = currentIndex(next);
    if (next.rest && ni !== -1) scheduleRestReminder(restLeftSec(next, t), next.items[ni].name);
  }
  function onStartStretches() {
    unlockAudio();
    tapHaptic();
    update({ ...session, stretchStarted: true });
  }
  const stretchGate = !!item && needsStretchGate(session);

  return (
    <div className="wizard">
      <div className="wiz-top">
        <div className="row" style={{ justifyContent: 'flex-start', gap: 6 }}>
          <button className="icon-btn" aria-label="Close" onClick={() => setSheet('exit')}>
            ✕
          </button>
          <button className="icon-btn" aria-label={soundOn ? 'Mute coach' : 'Unmute coach'} onClick={toggleSound}>
            {soundOn ? '🔊' : '🔇'}
          </button>
        </div>
        <div className="title">{session.title}</div>
        <div className="wiz-top-right">
          <button className="pause-btn" onClick={onPause}>
            ⏸ Pause
          </button>
          <div className="timer" title="Time on this exercise">
            ⏱ {fmtClock(clock)}
          </div>
        </div>
      </div>
      <div className="progress">
        <div style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      </div>

      {rest?.setup && item && (
        <div className="wiz-body setup-body">
          <div className="caps setup-title accent-text">Get set up</div>
          <div className="wiz-name">{item.name}</div>
          {(() => {
            const w = loadFor(session, idx);
            return w.weight ? <div className="setup-load">Load {w.weight} {w.unit}</div> : null;
          })()}
          {(() => {
            const k = artKey(session, item);
            return k ? <ExerciseArt key={`setup-art-${k}`} artKey={k} name={item.name} /> : null;
          })()}
          <div className="rest-panel">
            <div className="rest-left">
              <div className="caps accent-text">Pause</div>
              <div className={`rest-clock ${remaining <= 3 ? 'soon' : ''}`}>{fmtClock(remaining)}</div>
            </div>
            <div className="rest-btns">
              <button className="secondary" onClick={() => endRest(30)}>
                +30 s
              </button>
              <button className="primary" onClick={() => endRest()}>
                Start now
              </button>
            </div>
            <div className="rest-bar">
              <div style={{ width: `${(remaining / rest.total) * 100}%` }} />
            </div>
          </div>
        </div>
      )}

      {rest && !rest.setup && item && (
        <div className="rest-panel">
          <div className="rest-left">
            <div className="caps accent-text">{rest.program ? 'Rest · up to 2:00' : 'Rest'}</div>
            <div className={`rest-clock ${remaining <= 3 ? 'soon' : ''}`}>{fmtClock(remaining)}</div>
          </div>
          <div className="rest-btns">
            <button className="secondary" onClick={() => endRest(30)}>
              +30 s
            </button>
            <button className="primary" onClick={() => endRest()}>
              Skip rest
            </button>
          </div>
          <div className="rest-bar">
            <div style={{ width: `${(remaining / rest.total) * 100}%` }} />
          </div>
        </div>
      )}

      {item && rest?.setup ? null : stretchGate && item ? (
        <div className="wiz-body stretch-gate">
          <h1 className="gate-title">Ready for the stretches?</h1>
          <div className="wiz-name">{item.name}</div>
          {(() => {
            const k = artKey(session, item);
            return k ? <ExerciseArt key={`gate-art-${k}`} artKey={k} name={item.name} /> : null;
          })()}
          <p className="note">{item.detail}</p>
          <div className="wiz-actions">
            <button className="primary big" onClick={onStartStretches}>
              Start stretches
            </button>
          </div>
        </div>
      ) : item ? (
        <Step
          key={`${idx}-${item.sets.length}-${item.warmup ? 'w' : 'n'}`}
          data={data}
          session={session}
          idx={idx}
          item={item}
          now={now}
          coach={coach}
          resting={!!rest}
          paused={paused}
          pausedMs={session.pausedMs ?? 0}
          canBack={canBack}
          onBack={onBack}
          onLog={onLog}
          onWarmup={onWarmup}
          onSkip={onSkip}
        />
      ) : (
        <AllDone session={session} update={update} onFinish={onFinish} />
      )}

      {item && (
        <div className="next">
          <NextLine session={session} idx={idx} />
          <div className="next-links">
            <button className="link" onClick={() => setSheet('list')}>
              List
            </button>
            {(session.type === 'jump' || (session.type === 'strength' && EXERCISE_BY_ID[item.key])) && (
              <button className="link small" onClick={() => onProgress(session.type === 'jump' ? 'jump' : item.key)}>
                Progress
              </button>
            )}
          </div>
        </div>
      )}

      <MusicBar />

      {levelUp && (
        <button className="levelup" onClick={() => setLevelUp(null)} aria-label="Level up. Tap to dismiss">
          <strong>Level up! {levelUp.name}</strong>
          <span>
            {levelUp.to} {levelUp.unit}, up from {levelUp.from}
          </span>
        </button>
      )}

      {paused && (
        <div className="paused-panel" role="dialog" aria-label="Paused">
          <h1>Paused</h1>
          <p className="muted">{session.title}. The clocks are stopped.</p>
          <div className="paused-actions">
            <button className="primary big" onClick={onResume}>
              Resume
            </button>
            <button className="secondary" onClick={() => setSheet('exit')}>
              End workout
            </button>
          </div>
        </div>
      )}

      {sheet === 'list' && (
        <WhatsLeft
          session={session}
          now={now}
          onClose={() => setSheet(null)}
          onDoNow={(i) => {
            const next = { ...doNow(session, i, Date.now()), rest: undefined };
            cancelRestReminder();
            commit(next);
            announce(next);
            setSheet(null);
          }}
          onUndo={() => {
            const next = { ...undoLastSet(session, Date.now()), rest: undefined };
            cancelRestReminder();
            update(next);
            announce(next);
            setSheet(null);
          }}
        />
      )}
      {sheet === 'exit' && (
        <div className="overlay" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="grabber" />
            <h2 style={{ fontSize: '1.3rem' }}>Leave this workout?</h2>
            <p className="muted small">
              {done} of {total} done. Everything is saved as you go.
            </p>
            <div className="stack">
              <button className="primary" onClick={() => setSheet(null)}>
                Keep going
              </button>
              <button className="secondary" onClick={onHide}>
                Leave for now (resume from Home)
              </button>
              <button className="done-btn" onClick={onFinish}>
                Finish and save
              </button>
              <button className="text-btn danger" onClick={() => confirm('Discard this workout? Logged sets will be lost.') && onDiscard()}>
                Discard workout
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function NextLine({ session, idx }: { session: Session; idx: number }) {
  const item = session.items[idx];
  const order = upcoming(session);
  const next = order.length ? session.items[order[0]] : null;
  const leftAfter = Math.max(0, setsLeft(session) - 1);
  const moreSets = item.sets.length + 1 < item.targetSets;
  return (
    <div>
      <div style={{ fontWeight: 600 }}>
        {moreSets ? `Next: ${item.name} · set ${item.sets.length + 2}` : next ? `Next: ${next.name}` : 'Last one. Then finish.'}
      </div>
      <div className="muted small">{leftAfter} left after this</div>
    </div>
  );
}

function strengthTip(rec: Recommendation | null, last: LoggedSet | undefined, unit: Unit, range: RepRange): string | null {
  if (!rec || !last) return null;
  const diff = rec.weight - last.weight;
  if (rec.action === 'increase')
    return diff > STEP[unit]
      ? `Jump to ${rec.weight} ${unit}: ${last.reps} reps is well above ${range.min}-${range.max}`
      : `Up ${diff} ${unit}: you did ${last.reps} reps last set`;
  if (rec.action === 'decrease') return `Down ${-diff} ${unit}: ${last.reps} reps was under ${range.min}`;
  return `Same weight: ${last.reps} reps is in range`;
}

// ---------------------------------------------------------------- one step

interface StepProps {
  data: AppData;
  session: Session;
  idx: number;
  item: SessionItem;
  now: number;
  coach: Coach;
  resting: boolean;
  paused: boolean;
  pausedMs: number;
  canBack: boolean;
  onBack: () => void;
  onLog: (set: Omit<LoggedSet, 'at'>) => void;
  onWarmup: (set: Omit<LoggedSet, 'at'>) => void;
  onSkip: () => void;
}

function Step({ data, session, idx, item, now, coach, resting, paused, pausedMs, canBack, onBack, onLog, onWarmup, onSkip }: StepProps) {
  const unit = session.unit ?? data.settings.unit;
  const goal = session.goal ?? 'strength';
  const range = GOALS[goal].range;
  const lib = EXERCISE_BY_ID[item.key];
  const last = item.sets[item.sets.length - 1];
  const isStrength = session.type === 'strength';
  const weighted = item.tracking === 'weighted';
  const inBaseline = !!item.baseline && !item.sets.some((s) => classify(s.reps, range) === 'stay');
  const start = isStrength && weighted ? startFor(data.sessions, item.key, goal, unit) : null;
  const rec = isStrength && weighted && last ? recommendAfter(last, goal, unit, inBaseline) : null;

  const warm = needsWarmup(session, item);
  const initialWeight = warm ? warmupWeight(start?.weight ?? null, unit) : (rec?.weight ?? start?.weight ?? null);
  const initialReps = warm
    ? WARMUP_REPS
    : session.type === 'calisthenics' && item.tracking === 'bodyweight' ? CALI_DEFAULT_REPS
    : item.tracking === 'reps' ? (item.targetReps ?? 0) : weighted || item.tracking === 'bodyweight' ? Math.round((range.min + range.max) / 2) : null;
  const [weight, setWeight] = useState<string>(initialWeight?.toString() ?? '');
  const [reps, setReps] = useState<string>(initialReps?.toString() ?? '');
  const cali = session.type === 'calisthenics' ? caliExerciseForKey(item.key) : undefined;
  const caliReps = session.type === 'calisthenics' && item.tracking === 'bodyweight';
  const [info, setInfo] = useState(false);
  // Running Drill steps: the distance and pace cue, a Done button, no clock.
  const moveCue = session.type === 'calisthenics' && item.tracking === 'check' && /^mmd[12]:/.test(item.key);

  // Timed holds and sprints: Start -> 3, 2, 1 beeps -> "Go" -> stopwatch.
  const timedEntry = item.tracking === 'timed' || item.tracking === 'seconds';
  const sprint = session.type === 'hoops' && item.tracking === 'seconds';
  const stretch = STRETCH_BY_KEY[item.key.split('~')[0]];
  const [countdown, setCountdown] = useState<number | null>(null);
  const [goAt, setGoAt] = useState<number | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  // Pause: a 3-2-1 that was counting is cancelled (tap Start again); a running timer holds, then continues from where it stopped.
  const seenPausedMs = useRef(pausedMs);
  useEffect(() => {
    if (paused) {
      timers.current.forEach(clearTimeout);
      timers.current = [];
      setCountdown(null);
    } else {
      const gap = pausedMs - seenPausedMs.current;
      if (gap > 0) setGoAt((g) => (g ? g + gap : g));
    }
    seenPausedMs.current = pausedMs;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, pausedMs]);
  function startTimer() {
    unlockAudio();
    coach.sequence(START_COUNTDOWN_SEQUENCE);
    timers.current.forEach(clearTimeout);
    setGoAt(null);
    [3, 2, 1].forEach((n, i) =>
      timers.current.push(
        setTimeout(() => {
          setCountdown(n);
          coach.tone('tick');
        }, i * 1000),
      ),
    );
    timers.current.push(
      setTimeout(() => {
        setCountdown(null);
        setGoAt(Date.now());
        coach.tone('go');
      }, 3000),
    );
  }

  const sinceSec = Math.round((now - Date.parse(last?.at ?? item.startedAt ?? new Date(now).toISOString())) / 1000);
  const liveSec = goAt ? Math.round((now - goAt) / 1000) : sinceSec;
  const value = timedEntry && reps === '' ? liveSec : Number(reps);
  const w = Number(weight);
  const canLog = item.tracking === 'check' || (value > 0 && (!weighted || w > 0));

  function log() {
    if (!canLog) return;
    if (warm) return onWarmup({ weight: w, reps: value });
    if (timedEntry && goAt) coach.tone('done');
    onLog(item.tracking === 'check' ? { weight: 0, reps: 1 } : { weight: weighted ? w : 0, reps: value });
  }
  const bump = (d: number) => setReps(String(Math.min(caliReps ? CALI_MAX_REPS : Infinity, Math.max(caliReps ? 1 : 0, (reps === '' ? value : Number(reps)) + d))));

  const jumpInfo = JUMP_EXERCISES.find((j) => j.key === item.key);
  const sectionIdx = HOOPS_SECTIONS.findIndex((s) => s.name === item.group);
  const section = HOOPS_SECTIONS[sectionIdx];
  const sectionItems = session.items.filter((it) => it.group === item.group);
  const firstInSection = sectionItems[0] === item;

  let over = '';
  if (session.type === 'hoops') over = `${groupLabel(item.group)} · ${sectionItems.indexOf(item) + 1} of ${sectionItems.length}`;
  else if (item.tracking === 'check') over = groupLabel(item.group);
  else if (session.type === 'jump') over = `${fmtDayShort(session.startedAt)} · ${session.dayName ?? ''}`;
  else over = groupLabel(item.group);

  const showSets = item.tracking !== 'check' && item.targetSets > 1;

  return (
    <div className="wiz-body">
      <div className="caps center">{over}</div>
      <div className="wiz-name">
        {item.name}
        {item.skipped && !item.dropped && <span className="badge accent">Skipped earlier</span>}
      </div>
      {cali && (
        <div className="cali-meta">
          <InfoButton label={`About ${item.name}`} onClick={() => setInfo(true)} />
          {caliReps && <span className="badge">{cali.cadence}</span>}
        </div>
      )}
      {info && cali && <CaliExerciseInfo ex={cali} onClose={() => setInfo(false)} />}
      {warm && (
        <div className="wiz-sub">
          Warm-up set <span className="badge">doesn't count</span>
        </div>
      )}
      {showSets && !warm && (
        <div className="wiz-sub">
          Set {item.sets.length + 1} of {item.targetSets}
          {jumpInfo?.eachLeg ? ' · each leg' : ''}
          <span className="dots">
            {Array.from({ length: item.targetSets }, (_, i) => (
              <span key={i} className={`dot ${i < item.sets.length ? 'done' : i === item.sets.length ? 'now' : ''}`}>
                {i < item.sets.length ? '✓' : ''}
              </span>
            ))}
          </span>
        </div>
      )}
      {inBaseline && weighted && !warm && (
        <div className="center" style={{ marginTop: 8 }}>
          <span className="badge accent">Baseline: finding your weight</span>
        </div>
      )}
      {(() => {
        const k = artKey(session, item);
        return k && !resting ? <ExerciseArt key={`art-${k}`} artKey={k} name={item.name} /> : null;
      })()}
      {item.detail && !caliReps && (moveCue ? <p className="move-cue">{item.detail}</p> : <p className="note">{item.detail}</p>)}
      {session.type === 'hoops' && !sprint && firstInSection && section?.details && <p className="note accent-text">{section.details.join(' ')}</p>}
      {session.type === 'hoops' && !sprint && firstInSection && <p className="note">{COACHING_KEYS[sectionIdx % COACHING_KEYS.length]}</p>}

      {/* ---------- entry ---------- */}
      {weighted && (
        <div className="dial">
          <span className="caps">Weight</span>
          <div className="dial-row">
            <button onClick={() => setWeight(String(Math.max(0, (Number(weight) || 0) - STEP[unit])))} aria-label="Less weight">
              −
            </button>
            <div className="dial-value">
              <input inputMode="decimal" type="number" value={weight} placeholder="?" onChange={(e) => setWeight(e.target.value)} aria-label="Weight" />
              <span className="unit">{unit}</span>
            </div>
            <button onClick={() => setWeight(String((Number(weight) || 0) + STEP[unit]))} aria-label="More weight">
              +
            </button>
          </div>
          {warm ? (
            <div className="hint">{initialWeight ? 'About half your working weight' : 'Pick a light weight'}</div>
          ) : last ? (
            <div className="tip done-text">{strengthTip(rec, last, unit, range)}</div>
          ) : (
            <div className="hint">{start?.reason}</div>
          )}
          {lib?.equipment === 'barbell' && w > data.settings.barWeight && (
            <div className="hint">
              {perSide(w, data.settings.barWeight)} {unit} per side
            </div>
          )}
          {lib?.equipment === 'dumbbell' && <div className="hint">Per dumbbell</div>}
        </div>
      )}

      {stretch && <StretchGuide key={`guide-${item.key}`} stretch={stretch} coach={coach} paused={paused} onDone={() => onLog({ weight: 0, reps: 1 })} />}
      {item.tracking === 'check' && !stretch && !moveCue && <div className="big-clock huge">{fmtClock(liveActiveSec(session, idx, now))}</div>}

      {sprint && <SprintTimer item={item} coach={coach} paused={paused} onDone={(sec) => onLog({ weight: 0, reps: sec })} />}

      {timedEntry && !sprint && (
        <div className="center" style={{ marginTop: 18 }}>
          {countdown !== null ? (
            <div className="big-clock" style={{ margin: 0 }}>
              {countdown}
            </div>
          ) : (
            <button className="secondary" style={{ width: 'auto', padding: '10px 22px' }} onClick={startTimer}>
              {goAt ? '↺ Restart timer' : '▶ Start timer'}
            </button>
          )}
        </div>
      )}

      {item.tracking !== 'check' && !sprint && (
        <div className="dial active">
          <span className="caps">{timedEntry ? 'Seconds' : item.tracking === 'count' ? 'Makes' : 'Reps'}</span>
          <div className="dial-row">
            <button onClick={() => bump(timedEntry ? -5 : -1)} aria-label="Less">
              −
            </button>
            <div className="dial-value">
              <input
                inputMode="numeric"
                type="number"
                value={reps}
                placeholder={timedEntry ? String(liveSec) : '0'}
                onChange={(e) => setReps(caliReps && e.target.value !== '' ? String(Math.min(CALI_MAX_REPS, Math.max(0, Number(e.target.value)))) : e.target.value)}
                aria-label={timedEntry ? 'Seconds' : 'Reps'}
              />
            </div>
            <button onClick={() => bump(timedEntry ? 5 : 1)} aria-label="More">
              +
            </button>
          </div>
          <div className="hint">
            {warm && '10 easy reps'}
            {isStrength && !timedEntry && !warm && `Aim for ${range.min}-${range.max}`}
            {timedEntry && (goAt ? 'Timing… tap Log when you stop.' : 'Start the timer, or type the seconds.')}
            {item.tracking === 'reps' && `Target ${item.targetReps}${jumpInfo?.eachLeg ? ' per leg' : ''}`}
            {item.tracking === 'count' && 'How many went in'}
            {caliReps && `1-${CALI_MAX_REPS} reps`}
          </div>
          {isStrength && item.tracking === 'bodyweight' && last && (
            <div className="tip done-text">{last.reps >= range.max ? 'Top of your range' : last.reps < range.min ? 'Under your range' : 'In your range'}</div>
          )}
        </div>
      )}

      <div className="wiz-actions">
        {!sprint && (
        <button className="primary big" disabled={!canLog} onClick={log}>
          {warm ? 'Log warm-up' : item.tracking === 'check' ? (session.type === 'hoops' ? 'Done · next drill' : 'Done') : session.type === 'hoops' ? 'Log it' : caliReps ? 'Log' : 'Log set'}
        </button>
        )}
        <div className="wiz-secondary">
          <button className="text-btn" disabled={!canBack} onClick={onBack} aria-label="Back: undo the last tap">
            ‹ Back
          </button>
          <button className="text-btn" onClick={warm ? () => onWarmup({ weight: 0, reps: 0 }) : onSkip}>
            {warm ? 'Skip warm-up' : item.skipped ? 'Skip it for today' : 'Skip for now'}
          </button>
        </div>
      </div>
    </div>
  );
}

function AllDone({ session, update, onFinish }: { session: Session; update: (s: Session) => void; onFinish: () => void }) {
  const dropped = session.items.map((it, i) => [it, i] as const).filter(([it]) => it.dropped && !isComplete(it));
  return (
    <div className="center" style={{ paddingTop: 30 }}>
      <div style={{ fontSize: '3rem' }}>🎉</div>
      <h1>All done</h1>
      <p className="muted">{dropped.length ? `${dropped.length} skipped for today.` : 'Every set is logged.'}</p>
      {dropped.map(([it, i]) => (
        <div key={i} className="plan-row">
          <span>{it.name}</span>
          <button className="link" onClick={() => update(doNow(session, i, Date.now()))}>
            Do it now
          </button>
        </div>
      ))}
      <button className="done-btn" style={{ marginTop: 24, padding: 20, fontSize: '1.3rem' }} onClick={onFinish}>
        Finish and save
      </button>
    </div>
  );
}

function WhatsLeft({
  session,
  now,
  onClose,
  onDoNow,
  onUndo,
}: {
  session: Session;
  now: number;
  onClose: () => void;
  onDoNow: (i: number) => void;
  onUndo: () => void;
}) {
  const cur = currentIndex(session);
  const ll = lastLogged(session);
  let lastGroup = '';
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        <div className="row">
          <h2 style={{ fontSize: '1.4rem', margin: 0 }}>What's left</h2>
          {ll && (
            <button className="link small" onClick={onUndo}>
              Undo last entry
            </button>
          )}
        </div>
        <p className="muted small" style={{ marginTop: 4 }}>
          {fmtDayShort(session.startedAt)} · {setsLeft(session)} of {totalSets(session)} left
        </p>
        {session.items.map((it, i) => {
          const header = it.group !== lastGroup ? <div className="caps" style={{ margin: '14px 0 4px' }}>{groupLabel(it.group)}</div> : null;
          lastGroup = it.group;
          const doneIt = isComplete(it);
          const state = doneIt ? 'done' : i === cur ? 'now' : it.skipped || it.dropped ? 'skipped' : '';
          const sub = doneIt
            ? it.sets.map((s) => (it.tracking === 'weighted' ? `${s.weight}×${s.reps}` : it.tracking === 'check' ? 'Done' : s.reps)).join(', ')
            : it.dropped
              ? 'Skipped for today'
              : it.skipped
                ? 'Skipped for now'
                : it.tracking === 'check'
                  ? ''
                  : `${it.sets.length}/${it.targetSets} sets`;
          const t = liveActiveSec(session, i, now);
          return (
            <div key={i}>
              {header}
              <div className={`list-row ${state === 'now' ? 'now' : ''}`}>
                <span className={`status ${state}`}>{doneIt ? '✓' : ''}</span>
                <span>
                  <div style={{ fontWeight: 600, color: doneIt ? 'var(--muted)' : undefined }}>{it.name}
                    {it.skipped && !it.dropped && !doneIt && <span className="badge accent">Skipped earlier</span>}
                  </div>
                  {sub && <div className="sub">{sub}</div>}
                </span>
                <span className="small" style={{ textAlign: 'right' }}>
                  {state === 'now' ? (
                    <span className="caps accent-text">Now</span>
                  ) : !doneIt ? (
                    <button className="link" onClick={() => onDoNow(i)}>
                      Do now
                    </button>
                  ) : null}
                  {t > 0 && <div className="tiny muted">⏱ {fmtClock(t)}</div>}
                </span>
              </div>
            </div>
          );
        })}
        <button className="primary" style={{ marginTop: 16 }} onClick={onClose}>
          Back
        </button>
      </div>
    </div>
  );
}
