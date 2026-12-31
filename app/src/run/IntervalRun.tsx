import { BRAND_NAME } from '../brand';
import { useEffect, useMemo, useRef, useState } from 'react';
import { beep, unlockAudio } from '../coach/audio';
import { intervalSegmentCue, intervalTransitionSequence } from '../coach/cues';
import {
  completedSprints,
  cuesBetween,
  cuesFor,
  minLabel,
  planSec,
  positionAt,
  segments,
  type Cue,
  type IntervalPlan,
  type SegmentKind,
} from '../engine/intervals';
import { addFix, distanceIn, elapsedSec, newRun, pause, resume, type DistUnit } from '../engine/run';
import type { Session } from '../engine/types';
import { fmtClock } from '../format';
import { endTimer, showTimer } from '../liveActivity';
import { cancelIntervalAlerts, scheduleIntervalAlerts, setKeepAwake, tapHaptic } from '../native';
import { newId, type AppData } from '../store';
import { useCoach, useNow } from '../screens/Wizard';
import { openLocationSettings, watchLocation, type GpsStatus } from './location';

const LABEL: Record<SegmentKind, string> = { warmup: 'WARM UP', sprint: 'SPRINT', rest: 'REST', cooldown: 'COOL DOWN' };
const secWord = minLabel;

/** The Interval_Run start screen: the plan and a Start button, nothing else to choose. */
export function IntervalStart({ data, plan, onBack }: { data: AppData; plan: IntervalPlan; onBack: () => void }) {
  const { settings } = data;
  const unit: DistUnit = settings.runUnit ?? (settings.unit === 'kg' ? 'km' : 'mi');
  function start() {
    unlockAudio();
    const s: Session = {
      id: newId(),
      type: 'run',
      title: 'Run',
      startedAt: new Date().toISOString(),
      items: [],
      runData: newRun(unit),
      intervals: { plan, completedSprints: 0 },
    };
    data.setActive(s);
  }
  const rows: [string, string][] = [
    ['Warm up', `${secWord(plan.warmupSec)} easy`],
    ['Sprints', String(plan.sprints)],
    ['Sprint time', secWord(plan.sprintSec)],
    ['Rest time', secWord(plan.restSec)],
    ['Cool down', `${secWord(plan.cooldownSec)} easy`],
  ];
  return (
    <div className="run-setup interval-start">
      <button className="link back" onClick={onBack}>
        ‹ Back
      </button>
      <h1>Intervals</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        The coach tells you when to sprint and when to rest. GPS records distance, time and route.
      </p>
      <div className="card interval-plan">
        {rows.map(([k, v]) => (
          <div className="interval-row" key={k}>
            <span>{k}</span>
            <strong>{v}</strong>
          </div>
        ))}
        <div className="interval-row">
          <span>Total time</span>
          <strong>{minLabel(Math.round(planSec(plan) / 30) * 30)}</strong>
        </div>
      </div>
      <button className="primary big" style={{ marginTop: 14 }} onClick={start}>
        Start
      </button>
    </div>
  );
}

export function IntervalRun({ data, session, onFinish, onDiscard }: { data: AppData; session: Session; onFinish: () => void; onDiscard: () => void }) {
  const now = useNow(250);
  const [gps, setGps] = useState<GpsStatus>('starting');
  const [confirm, setConfirm] = useState(false);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const iv = session.intervals!;
  const plan = iv.plan;
  const segs = useMemo(() => segments(plan), [plan]);
  const cues = useMemo(() => cuesFor(segs), [segs]);
  const run = session.runData ?? newRun('mi');
  const startMs = Date.parse(session.startedAt);
  const skipMs = iv.skipMs ?? 0;
  const eff = elapsedSec(run, startMs, now) * 1000 + skipMs;
  const pos = positionAt(segs, eff);
  const paused = !!run.pausedAt;
  const coach = useCoach(data, paused);
  const unit = run.unit;
  const sprintNo = pos.segment.index;
  const sayOn = data.settings.voice;
  const beepOn = data.settings.beeps;
  const soundOn = sayOn || beepOn;
  const settingsRef = useRef(data.settings);
  settingsRef.current = data.settings;
  const finishedRef = useRef(false);
  const protectedTransitions = useRef(new Set<number>());

  function play(list: Cue[]) {
    const st = settingsRef.current;
    for (const call of list) {
      if (st.beeps) beep(call.beep);
    }
    let protectedSequence: ReturnType<typeof intervalTransitionSequence> | null = null;
    const standalone = [] as ReturnType<typeof intervalSegmentCue>[];
    for (const call of list) {
      if (call.type === 'count') {
        if (call.say === '3' && (segs[call.segment]?.kind === 'sprint' || segs[call.segment]?.kind === 'rest')) {
          const nextIndex = call.segment + 1;
          const next = segs[nextIndex];
          if (next) {
            protectedTransitions.current.add(nextIndex);
            protectedSequence = intervalTransitionSequence(next.kind);
          }
        }
        continue;
      }
      if (protectedTransitions.current.delete(call.segment)) continue;
      standalone.push(intervalSegmentCue(segs[call.segment].kind));
    }
    if (protectedSequence) coach.sequence(protectedSequence);
    else if (standalone.length) coach.sequence(standalone);
  }
  function update(patch: Partial<Session>) {
    const next = { ...sessionRef.current, ...patch };
    sessionRef.current = next;
    data.setActive(next);
  }

  // GPS recording, the same recorder as a normal run.
  useEffect(() => {
    setKeepAwake(true);
    document.body.classList.add('no-scroll');
    let stop = () => {};
    let closed = false;
    watchLocation((fix) => {
      const s = sessionRef.current;
      const r = s.runData ?? newRun('mi');
      const res = addFix(r, fix, Date.parse(s.startedAt));
      if (res.run === r) return;
      const next = { ...s, runData: res.run };
      sessionRef.current = next;
      data.setActive(next);
    }, setGps).then((fn) => {
      if (closed) fn();
      else stop = fn;
    });
    return () => {
      closed = true;
      stop();
      setKeepAwake(false);
      coach.stop();
      endTimer();
      cancelIntervalAlerts();
      document.body.classList.remove('no-scroll');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Spoken lines and beeps by the wall clock. After a long gap (reload, lock) only the part now running is spoken.
  const prev = useRef<number | null>(null);
  useEffect(() => {
    if (finishedRef.current) return;
    if (prev.current === null) {
      play(cuesBetween(cues, -1, eff).filter((c) => eff < 1500 || (c.type === 'start' && c.segment === pos.index)));
    } else if (eff - prev.current <= 2500) {
      play(cuesBetween(cues, prev.current, eff));
    } else {
      play(cuesBetween(cues, prev.current, eff).filter((c) => c.type === 'start' && c.segment === pos.index));
    }
    prev.current = eff;
    if (pos.done) {
      finishedRef.current = true;
      if (settingsRef.current.beeps) beep('done');
      onFinish();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);

  // Sprints completed, saved on the run.
  const done = completedSprints(segs, eff);
  useEffect(() => {
    if (done !== sessionRef.current.intervals?.completedSprints) update({ intervals: { ...sessionRef.current.intervals!, completedSprints: done } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  // Locked-screen cues: part-start alerts scheduled from the wall clock; rescheduled on pause, resume and skip.
  useEffect(() => {
    if (paused) {
      cancelIntervalAlerts();
      return;
    }
    const at = elapsedSec(sessionRef.current.runData ?? newRun('mi'), startMs, Date.now()) * 1000 + skipMs;
    scheduleIntervalAlerts(
      cues
        .filter((c) => c.type === 'start' && c.atMs > at)
        .map((c) => {
          const s = segs[c.segment];
          return { inMs: c.atMs - at, title: c.say, body: s.kind === 'sprint' ? `Sprint ${s.index} of ${plan.sprints}` : s.kind === 'rest' ? `Next: sprint ${s.index + 1} of ${plan.sprints}` : `${BRAND_NAME} Intervals` };
        }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, skipMs]);

  // Lock Screen / Dynamic Island: the current part and its countdown.
  useEffect(() => {
    const t = Date.now();
    const s = segs[pos.index];
    const detail = s.kind === 'sprint' || s.kind === 'rest' ? `Sprint ${s.index} of ${plan.sprints}` : 'Easy pace';
    if (paused) showTimer({ workout: 'Intervals', title: 'Paused', detail, mode: 'rest', start: t });
    else showTimer({ workout: 'Intervals', title: LABEL[s.kind], detail, mode: s.kind === 'sprint' ? 'exercise' : 'rest', start: t - (s.sec * 1000 - pos.leftMs), end: t + pos.leftMs });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos.index, paused, skipMs]);

  function togglePause() {
    unlockAudio();
    tapHaptic();
    const r = sessionRef.current.runData ?? newRun('mi');
    update({ runData: r.pausedAt ? resume(r, Date.now()) : pause(r, Date.now()) });
    coach.stop();
    protectedTransitions.current.clear();
    coach.cue(r.pausedAt ? 'resumed' : 'paused');
  }
  function skipPart() {
    unlockAudio();
    tapHaptic();
    coach.stop();
    protectedTransitions.current.clear();
    const s = sessionRef.current;
    const r = s.runData ?? newRun('mi');
    const cur = elapsedSec(r, Date.parse(s.startedAt), Date.now()) * 1000 + (s.intervals?.skipMs ?? 0);
    const p = positionAt(segs, cur);
    if (p.done) return;
    update({ intervals: { ...s.intervals!, skipMs: (s.intervals?.skipMs ?? 0) + p.leftMs } });
    // The clock effect then speaks only the start of the new part.
    prev.current = null;
  }
  function toggleSound() {
    const on = !soundOn;
    if (!on) {
      coach.stop();
      protectedTransitions.current.clear();
    } else unlockAudio();
    data.setSettings({ ...data.settings, voice: on, beeps: on });
  }

  const dist = distanceIn(run);
  const kind = pos.segment.kind;
  const sprintLine = kind === 'sprint' || kind === 'rest' ? `Sprint ${sprintNo} of ${plan.sprints}` : kind === 'warmup' ? `${plan.sprints} sprints next` : 'Easy pace';
  const gpsText = gps === 'denied' ? `Location is off for ${BRAND_NAME}` : gps === 'unavailable' ? 'No GPS signal yet' : gps === 'starting' && !run.points.length ? 'Finding GPS…' : null;

  return (
    <div className="wizard run interval-run">
      <div className="wiz-top">
        <div className="row" style={{ justifyContent: 'flex-start', gap: 6 }}>
          <button className="icon-btn" aria-label={soundOn ? 'Mute coach' : 'Unmute coach'} onClick={toggleSound}>
            {soundOn ? '🔊' : '🔇'}
          </button>
        </div>
        <div className="title">Intervals</div>
        <div className={`timer ${gps === 'ok' ? '' : 'muted'}`}>{gps === 'ok' ? '● GPS' : '○ GPS'}</div>
      </div>
      <div className="wiz-body interval-body">
        <div className={`interval-part ${kind}`} role="status" aria-live="polite">
          {paused ? 'PAUSED' : LABEL[kind]}
        </div>
        <div className="interval-left" aria-label="Time left in this part">
          {fmtClock(Math.ceil(pos.leftMs / 1000))}
        </div>
        <div className="interval-count">{sprintLine}</div>
        <div className="interval-total">
          <span className="caps">Total left</span> <strong>{fmtClock(Math.ceil(pos.totalLeftMs / 1000))}</strong>
          <span className="muted">
            {' · '}
            {dist.toFixed(2)} {unit}
          </span>
        </div>
        {gpsText && (
          <div className="muted small center">
            {gpsText}{' '}
            {gps === 'denied' && (
              <button className="link" onClick={openLocationSettings}>
                Open Settings
              </button>
            )}
          </div>
        )}
        <div className="wiz-actions">
          <div className="interval-btns">
            <button className={paused ? 'primary big' : 'secondary big-secondary'} onClick={togglePause}>
              {paused ? '▶ Resume' : '❚❚ Pause'}
            </button>
            <button className="secondary big-secondary" onClick={skipPart}>
              Skip part
            </button>
            <button
              className="done-btn"
              onClick={() => {
                unlockAudio();
                setConfirm(true);
              }}
            >
              End
            </button>
          </div>
        </div>
      </div>
      {confirm && (
        <div className="overlay" onClick={() => setConfirm(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="grabber" />
            <h2 style={{ fontSize: '1.3rem' }}>End your run?</h2>
            <p className="muted small">
              {done} of {plan.sprints} sprints done · {dist.toFixed(2)} {unit}
            </p>
            <div className="stack">
              <button
                className="done-btn"
                onClick={() => {
                  finishedRef.current = true;
                  onFinish();
                }}
              >
                End and save
              </button>
              <button className="primary" onClick={() => setConfirm(false)}>
                Keep going
              </button>
              <button className="text-btn danger" onClick={() => window.confirm('Discard this run?') && onDiscard()}>
                Discard run
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
