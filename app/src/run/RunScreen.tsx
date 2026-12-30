import { BRAND_NAME } from '../brand';
import { useEffect, useRef, useState } from 'react';
import { beep, speak, stopSpeaking, unlockAudio } from '../coach/audio';
import { spokenDuration } from '../coach/phrases';
import { ExerciseArt } from '../components/ExerciseArt';
import { addFix, currentPaceSec, distanceIn, elapsedSec, fmtPace, newRun, pause, paceSec, resume, type DistUnit } from '../engine/run';
import type { Session } from '../engine/types';
import { fmtClock } from '../format';
import { endTimer, showTimer } from '../liveActivity';
import { setKeepAwake, tapHaptic } from '../native';
import type { AppData } from '../store';
import { useNow } from '../screens/Wizard';
import { openLocationSettings, watchLocation, type GpsStatus } from './location';
import { RunRoute } from './RunRoute';

const unitWord = (u: DistUnit, n = 1) => (u === 'mi' ? (n === 1 ? 'mile' : 'miles') : n === 1 ? 'kilometer' : 'kilometers');

export function RunScreen({ data, session, onFinish, onDiscard }: { data: AppData; session: Session; onFinish: () => void; onDiscard: () => void }) {
  const now = useNow(500);
  const [gps, setGps] = useState<GpsStatus>('starting');
  const [confirm, setConfirm] = useState(false);
  const announced = useRef(false);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const run = session.runData ?? newRun('mi');
  const startMs = Date.parse(session.startedAt);
  const sec = elapsedSec(run, startMs, now);
  const unit = run.unit;
  const say = (t: string) => data.settings.voice && speak(t);
  const soundOn = data.settings.voice || data.settings.beeps;

  useEffect(() => {
    setKeepAwake(true);
    document.body.classList.add('no-scroll');
    const resumed = (sessionRef.current.runData?.points.length ?? 0) > 0;
    if (!announced.current) {
      announced.current = true;
      say(resumed ? 'Resuming your run.' : 'Run started. Finding GPS.');
    }
    let stop = () => {};
    let closed = false;
    watchLocation(
      (fix) => {
        const s = sessionRef.current;
        const r = s.runData ?? newRun('mi');
        const res = addFix(r, fix, Date.parse(s.startedAt));
        if (res.run === r) return;
        const next = { ...s, runData: res.run };
        sessionRef.current = next;
        data.setActive(next);
        for (const split of res.newSplits) {
          const n = next.runData!.splits.length;
          if (data.settings.beeps) beep('done');
          say(`${unitWord(unit)} ${n}. ${spokenDuration(split)}. Average pace ${spokenDuration(paceSec(next.runData!.distanceM, elapsedSec(next.runData!, Date.parse(s.startedAt), fix.t), unit) ?? 0)} per ${unitWord(unit)}.`);
        }
      },
      setGps,
    ).then((fn) => {
      // If the screen closed before the watcher started, stop it right away.
      if (closed) fn();
      else stop = fn;
    });
    return () => {
      closed = true;
      stop();
      setKeepAwake(false);
      stopSpeaking();
      endTimer();
      document.body.classList.remove('no-scroll');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lock Screen / Dynamic Island: time running, distance and pace.
  const dist = distanceIn(run);
  const avg = paceSec(run.distanceM, sec, unit);
  const cur = currentPaceSec(run);
  useEffect(() => {
    showTimer({
      workout: 'Run',
      title: `${dist.toFixed(2)} ${unit}`,
      detail: run.pausedAt ? 'Paused' : `Pace ${fmtPace(cur ?? avg)} /${unit}`,
      mode: 'exercise',
      start: Date.now() - sec * 1000,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Math.floor(dist * 100), !!run.pausedAt, run.splits.length]);

  function togglePause() {
    unlockAudio();
    tapHaptic();
    const t = Date.now();
    const next = { ...session, runData: run.pausedAt ? resume(run, t) : pause(run, t) };
    data.setActive(next);
    say(run.pausedAt ? 'Resumed.' : 'Paused.');
  }

  function toggleSound() {
    const on = !soundOn;
    if (!on) stopSpeaking();
    else unlockAudio();
    data.setSettings({ ...data.settings, voice: on, beeps: on });
  }

  const gpsText =
    gps === 'denied' ? `Location is off for ${BRAND_NAME}` : gps === 'unavailable' ? 'No GPS signal yet' : gps === 'starting' && !run.points.length ? 'Finding GPS…' : null;

  return (
    <div className="wizard run">
      <div className="wiz-top">
        <div className="row" style={{ justifyContent: 'flex-start', gap: 6 }}>
          <button className="icon-btn" aria-label="Close" onClick={() => setConfirm(true)}>
            ✕
          </button>
          <button className="icon-btn" aria-label={soundOn ? 'Mute coach' : 'Unmute coach'} onClick={toggleSound}>
            {soundOn ? '🔊' : '🔇'}
          </button>
        </div>
        <div className="title">Run</div>
        <div className={`timer ${gps === 'ok' ? '' : 'muted'}`}>{gps === 'ok' ? '● GPS' : '○ GPS'}</div>
      </div>

      <div className="wiz-body">
        <ExerciseArt key="warmup-run" artKey="warmup-run" name="Run" />
        <div className="run-time">{fmtClock(sec)}</div>
        <div className="run-stats">
          <div>
            <div className="v">{dist.toFixed(2)}</div>
            <div className="caps">{unit === 'mi' ? 'Miles' : 'Km'}</div>
          </div>
          <div>
            <div className="v">{fmtPace(cur)}</div>
            <div className="caps">Pace /{unit}</div>
          </div>
          <div>
            <div className="v">{fmtPace(avg)}</div>
            <div className="caps">Avg /{unit}</div>
          </div>
        </div>
        {gpsText ? (
          <div className="route empty">
            {gpsText}
            {gps === 'denied' && (
              <button className="link" onClick={openLocationSettings}>
                Open Settings
              </button>
            )}
          </div>
        ) : (
          <RunRoute points={run.points} live height={130} />
        )}
        {run.splits.length > 0 && (
          <div className="run-splits">
            {run.splits.slice(-4).map((s, i, arr) => (
              <span key={i}>
                {unit === 'mi' ? 'Mi' : 'Km'} {run.splits.length - arr.length + i + 1}: <strong>{fmtClock(s)}</strong>
              </span>
            ))}
          </div>
        )}
        <div className="wiz-actions">
          <div className="run-btns">
            <button className={run.pausedAt ? 'primary big' : 'secondary big-secondary'} onClick={togglePause}>
              {run.pausedAt ? '▶ Resume' : '❚❚ Pause'}
            </button>
            <button
              className="done-btn"
              onClick={() => {
                unlockAudio();
                setConfirm(true);
              }}
            >
              Finish
            </button>
          </div>
        </div>
      </div>

      {confirm && (
        <div className="overlay" onClick={() => setConfirm(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="grabber" />
            <h2 style={{ fontSize: '1.3rem' }}>Finish your run?</h2>
            <p className="muted small">
              {dist.toFixed(2)} {unit} in {fmtClock(sec)}
            </p>
            <div className="stack">
              <button className="done-btn" onClick={onFinish}>
                Finish and save
              </button>
              <button className="primary" onClick={() => setConfirm(false)}>
                Keep running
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
