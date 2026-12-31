import { BRAND_NAME } from '../brand';
import { useEffect, useMemo, useRef, useState } from 'react';
import { beep, unlockAudio, type BeepKind } from '../coach/audio';
import { FITNESS_EVENT_COUNTDOWN_SEQUENCE, fitnessCallCue, fitnessCue, START_COUNTDOWN_SEQUENCE } from '../coach/cues';
import { playCue, playSequence, stopRecordedCoach } from '../coach/recordedAudio';
import type { CueId } from '../coach/voiceManifest';
import { InfoButton, InfoSheet, type InfoSection } from '../components/InfoSheet';
import { formatRun, scoreTest } from '../engine/testScore';
import { markTestDone } from '../engine/coach/adapt';
import {
  advance,
  buildRecord,
  callsFor,
  gpsRunSeconds,
  loadTestState,
  MAX_REPS,
  newTestState,
  phaseRemaining,
  reduce,
  restRemaining,
  RUN_MILES,
  saveTestState,
  scoringFor,
  type TestAction,
  type TestKind,
  type TestState,
  runEntrySeconds,
  validRepCount,
} from '../engine/coach/fitnessTest';
import type { FitnessTestRecord } from '../engine/coach/types';
import { PHYSICAL_FITNESS_TEST, TEST_KIND_LABEL } from '../engine/coach/fitnessTestLabels';
import { addFix, distanceIn } from '../engine/run';
import { fmtClock, todayLocal } from '../format';
import { endTimer, showTimer } from '../liveActivity';
import { cancelRestReminder, scheduleRestReminder, setKeepAwake } from '../native';
import { openLocationSettings, watchLocation, type GpsStatus } from '../run/location';
import { newId, type AppData } from '../store';
import './fitnessTest.css';

const PUSHUP_INFO: InfoSection[] = [
  { heading: 'Start position', body: 'Front-leaning rest: hands where they are comfortable, feet together or up to 12 inches apart, body in a generally straight line from shoulders to ankles. Feet are not braced.' },
  {
    heading: 'A rep that counts',
    items: [
      'Bend your elbows and lower your whole body as one unit until your upper arms are at least parallel to the ground.',
      'Push back up until your arms are fully extended.',
      'Your body stays rigid and straight the whole time.',
      'A rep does not count if your body is not straight, your upper arms do not get parallel, or your arms do not fully extend.',
    ],
  },
  {
    heading: 'Resting',
    items: [
      'The only rest position is the up position. You may sag in the middle or flex your back.',
      'You may bend your knees, but not so much that your legs carry most of your weight.',
      'The event ends if you rest on the ground, lift a hand or foot, or carry most of your weight on your legs.',
    ],
  },
  {
    heading: 'Key checkpoints',
    items: [
      'Your chest may touch the ground if it gives no advantage. No bouncing.',
      'You may do the event on your fists. You may not cross your feet.',
      'You may move your hands or feet if they stay on the ground.',
      'On a mat, your whole body stays on the mat. No bare feet.',
      'In the manual, if the first 10 are not done correctly you go to your knees and retest. After 10 counted reps there are no restarts.',
    ],
  },
  { heading: `In ${BRAND_NAME}`, body: 'You get 2 minutes. Count your completed reps. Enter the total when time ends.' },
];

const SITUP_INFO: InfoSection[] = [
  {
    heading: 'Start position',
    items: [
      'Lie on your back with your knees bent at 90 degrees and your feet together or up to 12 inches apart.',
      'Another person holds your ankles with their hands only. No other way of holding the feet is allowed.',
      'Interlock your fingers behind your head, with the backs of your hands on the ground.',
    ],
  },
  {
    heading: 'A rep that counts',
    items: [
      'Raise your upper body to or past vertical, where the base of your neck is above the base of your spine.',
      'Lower until the bottom of your shoulder blades touch the ground.',
      'A rep does not count if you do not reach vertical, your fingers come apart, you arch your back and lift your buttocks, or your knees go past 90 degrees.',
    ],
  },
  {
    heading: 'Resting',
    items: [
      'The only rest position is the up position.',
      'The event ends if you rest in the down position or use your hands or anything else to pull or push yourself up or to hold the up position.',
    ],
  },
  {
    heading: 'Key checkpoints',
    items: [
      'Both heels stay on the ground. If a foot lifts, that rep does not count.',
      'Do not swing your arms or push off the ground with your hands to come up.',
      'Your elbows may go inside or outside your knees but may not lock onto or brace against your legs.',
      'On a mat, your whole body stays on the mat.',
      'In the manual, if the first 10 are not done correctly you retest. After 10 counted reps there are no restarts.',
    ],
  },
  { heading: `In ${BRAND_NAME}`, body: 'You get 2 minutes. Count your completed reps. Enter the total when time ends.' },
];

const RUN_INFO: InfoSection[] = [
  { heading: 'The event', body: 'Run 2 miles in the shortest time you can, at your own pace. The clock starts on "go". Walking is allowed but is discouraged by the manual.' },
  {
    heading: 'Rules',
    items: [
      'Complete the run without any physical help. Being pulled, pushed, picked up or carried ends the event.',
      'Leaving the marked course for any reason ends the event.',
      'A pacer may run ahead of, beside or behind you if there is no physical contact and no one else is hindered.',
      'Cheering and calling out your elapsed time is allowed.',
    ],
  },
  { heading: `In ${BRAND_NAME}`, body: 'Record with GPS and the time stops at 2 miles, or enter your time from a watch or track as minutes and seconds.' },
];

/** Re-renders on an interval so wall-clock countdowns stay current. */
function useTick(ms: number): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export function FitnessTest({ data, kind, onDone, onExit }: { data: AppData; kind: TestKind; onDone: (record: FitnessTestRecord) => void; onExit: () => void }) {
  const sub = data.user.sub;
  const { settings, coachProfile, program, fitnessTests } = data;
  const [state, setState] = useState<TestState>(() => {
    const saved = loadTestState(sub);
    if (saved && saved.kind === kind) return advance(saved, Date.now());
    return newTestState(newId(), kind, Date.now(), kind === 'practice' ? undefined : program?.id);
  });
  const stateRef = useRef(state);
  stateRef.current = state;
  const send = (a: TestAction) => setState((s) => reduce(s, a, Date.now()));
  // For GPS fixes, which can arrive several at a time: update the ref right away so the next fix sees this one.
  const applyNow = (a: TestAction) => {
    const next = reduce(stateRef.current, a, Date.now());
    stateRef.current = next;
    setState(next);
  };
  const now = useTick(250);
  const [info, setInfo] = useState<'pushups' | 'situps' | 'run' | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [gps, setGps] = useState<GpsStatus>('starting');
  const [count, setCount] = useState('');

  const scoring = useMemo(
    () => scoringFor(kind, coachProfile?.scoring, fitnessTests, state.programId),
    [kind, coachProfile?.scoring, fitnessTests, state.programId],
  );

  const cue = (id: CueId) => {
    if (settings.voice) void playCue(id);
  };
  const sequence = (ids: readonly CueId[]) => {
    if (settings.voice) void playSequence(ids);
  };
  const tone = (kind: BeepKind) => settings.beeps && beep(kind);

  // Keep the state on the device so a reload resumes; stop everything when the screen closes.
  useEffect(() => {
    saveTestState(sub, state);
  }, [sub, state]);
  useEffect(() => {
    setKeepAwake(true);
    return () => {
      setKeepAwake(false);
      stopRecordedCoach();
      endTimer();
      cancelRestReminder();
    };
  }, []);
  const audioStep = useRef(state.step);
  useEffect(() => {
    if (audioStep.current !== state.step) stopRecordedCoach();
    audioStep.current = state.step;
  }, [state.step]);

  // Move the phases by the wall clock.
  useEffect(() => {
    if (state.phase === 'getready' || state.phase === 'active') setState((s) => advance(s, now));
  }, [now, state.phase]);

  // Spoken calls and beeps. Countdown recordings start once as protected sequences; visuals keep wall-clock time.
  const last = useRef({ step: state.step, phase: state.phase, rem: phaseRemaining(state, Date.now()), rest: restRemaining(state, Date.now()) });
  useEffect(() => {
    const prev = last.current;
    const rem = phaseRemaining(state, now);
    const rest = restRemaining(state, now);
    if (prev.step === state.step) {
      if (prev.phase === state.phase && (state.phase === 'getready' || state.phase === 'active') && prev.rem !== null && rem !== null && prev.rem - rem <= 5) {
        if (state.phase === 'getready' && prev.rem > 3 && rem === 3) sequence(START_COUNTDOWN_SEQUENCE);
        if (state.phase === 'active' && prev.rem > 10 && rem === 10) sequence(FITNESS_EVENT_COUNTDOWN_SEQUENCE);
        for (const call of callsFor(state.phase, prev.rem, rem)) {
          // The protected sequences own the recorded 3-2-1-Go and 10-through-1-Stop clips.
          if (state.phase === 'active' && (call.say === 'One minute remaining' || call.say === 'Thirty seconds remaining')) {
            const recorded = fitnessCallCue(call.say);
            if (recorded) cue(recorded);
          }
          if (call.beep) tone(call.beep);
        }
      } else if (prev.phase === 'ready' && state.phase === 'getready') cue(fitnessCue('get-set'));
      else if (prev.phase === 'getready' && state.phase === 'active') tone('go');
      else if (prev.phase === 'active' && state.phase === 'confirm') tone('done');
      else if ((state.step === 'rest1' || state.step === 'rest2') && prev.rest > 0 && rest === 0) {
        tone('done');
        cue(fitnessCue('rest-over'));
      }
    }
    last.current = { step: state.step, phase: state.phase, rem, rest };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, state.step, state.phase]);

  // Rep entry starts blank for every completed event; blank is never treated as zero.
  useEffect(() => {
    if (state.phase === 'confirm') setCount('');
  }, [state.phase, state.step]);

  // Rest reminder with the phone locked.
  useEffect(() => {
    if ((state.step === 'rest1' || state.step === 'rest2') && state.restStart !== null) {
      const left = restRemaining(stateRef.current, Date.now());
      if (left > 0) scheduleRestReminder(left, state.step === 'rest1' ? 'Sit-ups' : '2-mile run');
    } else cancelRestReminder();
  }, [state.step, state.restStart]);

  // Lock Screen / Dynamic Island.
  useEffect(() => {
    const s = state;
    const event = s.step === 'pushups' ? 'Push-ups' : s.step === 'situps' ? 'Sit-ups' : null;
    if (event && (s.phase === 'getready' || s.phase === 'active')) {
      const len = s.phase === 'getready' ? 10_000 : 120_000;
      showTimer({ workout: PHYSICAL_FITNESS_TEST, title: event, detail: s.phase === 'getready' ? 'Get set' : 'Count completed reps', mode: 'rest', start: s.phaseStart, end: s.phaseStart + len });
    } else if ((s.step === 'rest1' || s.step === 'rest2') && s.restStart !== null) {
      showTimer({ workout: PHYSICAL_FITNESS_TEST, title: 'Rest', detail: `Next: ${s.step === 'rest1' ? 'Sit-ups' : '2-mile run'}`, mode: 'rest', start: s.restStart, end: s.restStart + 600_000 });
    } else if (s.step === 'run' && s.run.mode === 'gps' && s.run.startedAt) {
      showTimer({ workout: PHYSICAL_FITNESS_TEST, title: '2-mile run', detail: 'GPS', mode: 'exercise', start: s.run.startedAt });
    } else endTimer();
  }, [state.step, state.phase, state.phaseStart, state.restStart, state.run.mode, state.run.startedAt]);

  // GPS for the 2-mile run: counts only after the run has started; stops the clock at 2 miles.
  const gpsOn = state.step === 'run' && state.run.mode === 'gps';
  useEffect(() => {
    if (!gpsOn) return;
    let stop = () => {};
    let closed = false;
    watchLocation((fix) => {
      const s = stateRef.current;
      if (s.step !== 'run' || s.run.mode !== 'gps' || !s.run.startedAt || !s.run.data) return;
      const res = addFix(s.run.data, fix, s.run.startedAt);
      if (res.run === s.run.data) return;
      const secs = gpsRunSeconds(res.run);
      if (secs !== null) {
        tone('done');
        cue(fitnessCue('two-miles-stopped'));
        applyNow({ type: 'setRun', seconds: secs, source: 'gps' });
      } else applyNow({ type: 'gps', data: res.run });
    }, setGps).then((fn) => {
      if (closed) fn();
      else stop = fn;
    });
    return () => {
      closed = true;
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gpsOn]);

  function save() {
    const rec = buildRecord(state, scoring, todayLocal());
    data.saveFitnessTest(rec);
    if (rec.kind !== 'practice') {
      for (const w of data.programWeeks) {
        const next = markTestDone(w, rec);
        if (next !== w) {
          data.saveProgramWeek(next);
          break;
        }
      }
    }
    saveTestState(sub, null);
    onDone(rec);
  }
  function exit() {
    saveTestState(sub, null);
    onExit();
  }

  const title = TEST_KIND_LABEL[kind];
  const infoFor = info === 'pushups' ? { t: 'Push-up event', s: PUSHUP_INFO } : info === 'situps' ? { t: 'Sit-up event', s: SITUP_INFO } : info === 'run' ? { t: '2-mile run', s: RUN_INFO } : null;
  const infoKey = state.step === 'pushups' ? 'pushups' : state.step === 'situps' ? 'situps' : state.step === 'run' ? 'run' : null;

  return (
    <div className="pt">
      <div className="pt-top">
        <button className="icon-btn" aria-label="Close" onClick={() => setConfirmExit(true)}>
          ✕
        </button>
        <div className="title">{title}</div>
        {infoKey && state.phase !== 'getready' && state.phase !== 'active' ? <InfoButton label="Event rules" onClick={() => setInfo(infoKey)} /> : <span />}
      </div>
      <div className="pt-body">
        {state.step === 'intro' && <Intro scoring={scoring} kind={kind} onStart={() => { unlockAudio(); send({ type: 'begin' }); }} />}
        {(state.step === 'pushups' || state.step === 'situps') && (
          <Event
            state={state}
            now={now}
            name={state.step === 'pushups' ? 'Push-ups' : 'Sit-ups'}
            number={state.step === 'pushups' ? 1 : 2}
            count={count}
            setCount={setCount}
            onInfo={() => setInfo(state.step === 'pushups' ? 'pushups' : 'situps')}
            onStart={() => { unlockAudio(); send({ type: 'startEvent' }); }}
            onConfirm={() => {
              if (validRepCount(count)) send({ type: 'confirm', count: Number(count) });
            }}
          />
        )}
        {(state.step === 'rest1' || state.step === 'rest2') && (
          <Rest state={state} now={now} next={state.step === 'rest1' ? 'Sit-ups' : '2-mile run'} onNext={() => { unlockAudio(); send({ type: 'endRest' }); }} />
        )}
        {state.step === 'run' && (
          <RunStep
            state={state}
            gps={gps}
            onInfo={() => setInfo('run')}
            send={send}
            onStartGps={() => {
              tone('go');
              cue(fitnessCue('go'));
            }}
          />
        )}
        {state.step === 'results' && <Results state={state} scoring={scoring} onSave={save} onDiscard={() => setConfirmExit(true)} />}
      </div>
      {infoFor && <InfoSheet title={infoFor.t} sections={infoFor.s} onClose={() => setInfo(null)} />}
      {confirmExit && (
        <div className="overlay" onClick={() => setConfirmExit(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="grabber" />
            <h2 style={{ fontSize: '1.3rem' }}>{state.step === 'results' ? "Leave without saving?" : 'End this Physical Fitness Test?'}</h2>
            <p className="muted small">The results of this Physical Fitness Test will not be saved.</p>
            <div className="stack">
              <button className="primary" onClick={() => setConfirmExit(false)}>
                {state.step === 'results' ? 'Back to results' : 'Keep going'}
              </button>
              <button className="text-btn danger" onClick={exit}>
                End Physical Fitness Test
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function scoringLine(scoring: ReturnType<typeof scoringFor>): string {
  return scoring ? `Points for ${scoring.ageGroup}, ${scoring.sex}` : 'Raw results only (no scoring)';
}

function Intro({ scoring, kind, onStart }: { scoring: ReturnType<typeof scoringFor>; kind: TestKind; onStart: () => void }) {
  return (
    <>
      <h1 className="pt-h">{TEST_KIND_LABEL[kind]}</h1>
      <p className="pt-sub">The {PHYSICAL_FITNESS_TEST}, in this order:</p>
      <ol className="pt-lines">
        <li>
          <span className="n">1</span>
          <span>
            <strong>Push-ups</strong>, 2 minutes
          </span>
        </li>
        <li>
          <span className="n">2</span>
          <span>
            <strong>Sit-ups</strong>, 2 minutes
          </span>
        </li>
        <li>
          <span className="n">3</span>
          <span>
            <strong>2-mile run</strong>, GPS or your own time
          </span>
        </li>
      </ol>
      <p className="pt-note">There is a 10-minute rest between events. You can end a rest early. Count your completed reps and enter each total when time ends. Find a partner or a mat for the sit-ups.</p>
      <p className="pt-scoring">{scoringLine(scoring)}</p>
      <p className="pt-note">{BRAND_NAME} is a tracking tool and doesn't give medical advice.</p>
      <div className="pt-actions">
        <button className="primary big" onClick={onStart}>
          Start
        </button>
      </div>
    </>
  );
}

function Event({
  state,
  now,
  name,
  number,
  count,
  setCount,
  onInfo,
  onStart,
  onConfirm,
}: {
  state: TestState;
  now: number;
  name: string;
  number: number;
  count: string;
  setCount: (v: string) => void;
  onInfo: () => void;
  onStart: () => void;
  onConfirm: () => void;
}) {
  const rem = phaseRemaining(state, now);
  if (state.phase === 'ready')
    return (
      <>
        <h1 className="pt-h">{name}</h1>
        <p className="pt-sub">Event {number} of 3 · 2 minutes</p>
        <ul className="pt-lines">
          <li>
            <span className="n">1</span>
            <span>{number === 1 ? 'Get into the front-leaning rest position, body in a straight line.' : 'Lie on your back, knees bent at 90 degrees, fingers interlocked behind your head.'}</span>
          </li>
          <li>
            <span className="n">2</span>
            <span>Tap Start. You get a 10-second get-ready, then 2 minutes.</span>
          </li>
          <li>
            <span className="n">3</span>
            <span>Count your completed reps. Enter the total when time ends.</span>
          </li>
        </ul>
        <button className="link" style={{ justifySelf: 'center', alignSelf: 'center' }} onClick={onInfo}>
          Read the rules
        </button>
        <div className="pt-actions">
          <button className="primary big" onClick={onStart}>
            Start
          </button>
        </div>
      </>
    );
  if (state.phase === 'getready')
    return (
      <div className="pt-center">
        <h1 className="pt-h">{name}</h1>
        <div className="pt-sub">Get set</div>
        <div className="pt-clock big">{rem}</div>
      </div>
    );
  if (state.phase === 'active')
    return (
      <div className="pt-center pt-active">
        <h1 className="pt-h">{name}</h1>
        <div className={`pt-clock ${rem !== null && rem <= 10 ? 'warn' : ''}`}>{fmtClock(rem ?? 0)}</div>
        <p className="pt-active-note">Count your completed reps. Enter the total when time ends.</p>
      </div>
    );
  const valid = validRepCount(count);
  return (
    <>
      <h1 className="pt-h">How many reps did you complete?</h1>
      <div className="pt-center">
        <label className="pt-count-field">
          <span>Completed reps</span>
          <input aria-label="Completed reps" type="number" inputMode="numeric" min={0} max={MAX_REPS} step={1} value={count} onChange={(e) => setCount(e.target.value)} />
        </label>
        {!valid && count.trim() !== '' && <p className="pt-err">Enter a whole number from 0 to {MAX_REPS}.</p>}
      </div>
      <div className="pt-actions">
        <button className="primary big" disabled={!valid} onClick={onConfirm}>
          Confirm
        </button>
      </div>
    </>
  );
}

function Rest({ state, now, next, onNext }: { state: TestState; now: number; next: string; onNext: () => void }) {
  const left = restRemaining(state, now);
  return (
    <>
      <h1 className="pt-h">Rest</h1>
      <p className="pt-sub">Next: {next}</p>
      <div className="pt-center">
        <div className={`pt-clock big ${left === 0 ? 'warn' : ''}`}>{fmtClock(left)}</div>
        <p className="pt-note">{left === 0 ? 'Rest is over. Start when you are ready.' : 'You can end the rest early.'}</p>
      </div>
      <div className="pt-actions">
        <button className="primary big" onClick={onNext}>
          Start next event
        </button>
      </div>
    </>
  );
}

function RunStep({ state, gps, onInfo, send, onStartGps }: { state: TestState; gps: GpsStatus; onInfo: () => void; send: (a: TestAction) => void; onStartGps: () => void }) {
  const mode = state.run.mode;
  const [minutes, setMinutes] = useState('');
  const [seconds, setSeconds] = useState('');
  const secondsRef = useRef<HTMLInputElement>(null);
  const now = useTick(500);
  if (mode === 'choose')
    return (
      <>
        <h1 className="pt-h">2-mile run</h1>
        <p className="pt-sub">Event 3 of 3</p>
        <div className="pt-choice">
          <button className="card" onClick={() => { unlockAudio(); send({ type: 'chooseRun', mode: 'gps' }); }}>
            <strong>Record with GPS</strong>
            <span className="muted small">Time stops by itself at 2 miles.</span>
          </button>
          <button className="card" onClick={() => send({ type: 'chooseRun', mode: 'manual' })}>
            <strong>Enter my time</strong>
            <span className="muted small">Type minutes and seconds from a watch or a track.</span>
          </button>
        </div>
        <button className="link" style={{ alignSelf: 'center' }} onClick={onInfo}>
          Read the rules
        </button>
      </>
    );
  if (mode === 'manual') {
    const secs = runEntrySeconds(minutes, seconds);
    const typed = minutes !== '' || seconds !== '';
    const digits = (value: string) => value.replace(/\D/g, '').slice(0, 2);
    return (
      <>
        <h1 className="pt-h">Your 2-mile time</h1>
        <p className="pt-sub">Minutes and seconds, like 16 and 15</p>
        <div className="pt-center">
          <div className="pt-time-row">
            <label className="pt-time-field">
              <span>Minutes</span>
              <input
                className="pt-time"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={2}
                placeholder="00"
                autoComplete="off"
                value={minutes}
                onChange={(e) => {
                  const v = digits(e.target.value);
                  setMinutes(v);
                  if (v.length === 2) secondsRef.current?.focus();
                }}
              />
            </label>
            <span className="pt-time-colon" aria-hidden="true">
              :
            </span>
            <label className="pt-time-field">
              <span>Seconds</span>
              <input
                ref={secondsRef}
                className="pt-time"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={2}
                placeholder="00"
                autoComplete="off"
                value={seconds}
                onChange={(e) => setSeconds(digits(e.target.value))}
              />
            </label>
          </div>
          {typed && secs === null && <p className="pt-err">Enter minutes 0 to 99 and seconds 0 to 59. The time must be above zero.</p>}
        </div>
        <div className="pt-actions">
          <button
            className="primary big"
            disabled={secs === null}
            onClick={() => secs !== null && send({ type: 'setRun', seconds: secs, source: 'manual' })}
          >
            Save time
          </button>
          <button className="text-btn" onClick={() => send({ type: 'chooseRun', mode: 'choose' })}>
            Back
          </button>
        </div>
      </>
    );
  }
  const started = state.run.startedAt;
  const dist = state.run.data ? distanceIn(state.run.data) : 0;
  const gpsText = gps === 'denied' ? `Location is off for ${BRAND_NAME}` : gps === 'unavailable' ? 'No GPS signal yet' : gps === 'starting' ? 'Finding GPS…' : 'GPS ready';
  return (
    <>
      <h1 className="pt-h">2-mile run</h1>
      <p className="pt-sub">
        {gpsText}
        {gps === 'denied' && (
          <>
            {' · '}
            <button className="link" onClick={openLocationSettings}>
              Open Settings
            </button>
          </>
        )}
      </p>
      <div className="pt-center">
        <div className="pt-clock big">{started ? fmtClock((now - started) / 1000) : '0:00'}</div>
        {started ? (
          <>
            <div className="pt-bar" aria-hidden="true">
              <div style={{ width: `${Math.min(100, (dist / RUN_MILES) * 100)}%` }} />
            </div>
            <p className="pt-sub">
              {dist.toFixed(2)} of {RUN_MILES}.00 miles
            </p>
          </>
        ) : (
          <p className="pt-note">Stand at the start line. Tap Start run when you begin. The time stops at 2 miles.</p>
        )}
      </div>
      <div className="pt-actions">
        {!started && (
          <button
            className="primary big"
            disabled={gps === 'denied'}
            onClick={() => {
              onStartGps();
              send({ type: 'startGps' });
            }}
          >
            Start run
          </button>
        )}
        <button className="text-btn" onClick={() => send({ type: 'chooseRun', mode: 'manual' })}>
          Enter my time instead
        </button>
      </div>
    </>
  );
}

function Results({ state, scoring, onSave, onDiscard }: { state: TestState; scoring: ReturnType<typeof scoringFor>; onSave: () => void; onDiscard: () => void }) {
  const raw = { pushups: state.pushups, situps: state.situps, runSeconds: state.runSeconds };
  const score = scoreTest(raw, scoring);
  const yn = (b: boolean) => (b ? 'Yes' : 'No');
  return (
    <>
      <h1 className="pt-h">Results</h1>
      <table className="pt-table">
        <thead>
          <tr>
            <th>Event</th>
            <th>Result</th>
            {score && <th>Points</th>}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Push-ups</td>
            <td>{state.pushups ?? '–'}</td>
            {score && <td>{score.pushups}</td>}
          </tr>
          <tr>
            <td>Sit-ups</td>
            <td>{state.situps ?? '–'}</td>
            {score && <td>{score.situps}</td>}
          </tr>
          <tr>
            <td>2-mile run</td>
            <td>{state.runSeconds === null ? '–' : formatRun(state.runSeconds)}</td>
            {score && <td>{score.run}</td>}
          </tr>
          {score && (
            <tr className="total">
              <td>Total</td>
              <td />
              <td>{score.total}</td>
            </tr>
          )}
        </tbody>
      </table>
      {score ? (
        <div className="pt-facts">
          <div>
            <span>60+ points in each event</span>
            <strong>{yn(score.eventsAt60.every(Boolean))}</strong>
          </div>
          <div>
            <span>180+ points total</span>
            <strong>{yn(score.totalAt180)}</strong>
          </div>
        </div>
      ) : (
        <p className="pt-note">Raw results only. No scoring was chosen.</p>
      )}
      <p className="pt-note">{scoringLine(scoring)}</p>
      <div className="pt-actions">
        <button className="primary big" onClick={onSave}>
          Save
        </button>
        <button className="text-btn" onClick={onDiscard}>
          Don't save
        </button>
      </div>
    </>
  );
}
