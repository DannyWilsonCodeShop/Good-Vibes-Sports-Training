import { useEffect, useRef, useState } from 'react';
import { unlockAudio } from '../coach/audio';
import type { SessionItem } from '../engine/types';
import type { Coach } from './Wizard';

export const SPRINT_GOAL_SEC = 60;

/** 58.4 -> "58.4", 64.25 -> "1:04.2" */
export function fmtSprint(sec: number): string {
  const tenths = Math.floor(sec * 10) / 10;
  if (tenths < 60) return tenths.toFixed(1);
  const m = Math.floor(tenths / 60);
  return `${m}:${(tenths - m * 60).toFixed(1).padStart(4, '0')}`;
}

const spokenSprint = (sec: number) => {
  const s = Math.round(sec);
  return s < 60 ? `${s} seconds` : `${Math.floor(s / 60)} minute ${s % 60} seconds`;
};

/**
 * Timed sprint (17s): START -> 3-2-1 -> GO -> stopwatch -> STOP -> result (reward under a minute) -> logged.
 * Every sprint's time is shown as a split list with the best marked.
 */
export function SprintTimer({ item, coach, onDone, paused = false }: { item: SessionItem; coach: Coach; onDone: (seconds: number) => void; paused?: boolean }) {
  const [phase, setPhase] = useState<'ready' | 'count' | 'run' | 'result'>('ready');
  const [count, setCount] = useState(3);
  const [startAt, setStartAt] = useState(0);
  const [result, setResult] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [pausedAt, setPausedAt] = useState<number | null>(paused ? Date.now() : null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  // Pause: the stopwatch holds and continues from where it stopped; a 3-2-1 that was counting starts over from START.
  useEffect(() => {
    if (paused) {
      setPausedAt((p) => p ?? Date.now());
      if (phase === 'count') {
        timers.current.forEach(clearTimeout);
        timers.current = [];
        setPhase('ready');
      }
    } else if (pausedAt !== null) {
      const gap = Date.now() - pausedAt;
      setStartAt((s) => s + gap);
      setPausedAt(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused]);
  // After the result shows for a moment, log it (the moment does not run down while paused).
  useEffect(() => {
    if (phase !== 'result' || paused) return;
    const t = setTimeout(() => onDone(result), 2600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, paused]);
  useEffect(() => {
    if (phase !== 'run') return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [phase]);

  const times = item.sets.map((s) => s.reps);
  const best = times.length ? Math.min(...times) : null;

  function start() {
    unlockAudio();
    setPhase('count');
    [3, 2, 1].forEach((n, i) =>
      timers.current.push(
        setTimeout(() => {
          setCount(n);
          coach.tone('tick');
        }, i * 1000),
      ),
    );
    timers.current.push(
      setTimeout(() => {
        const t = Date.now();
        setStartAt(t);
        setNow(t);
        setPhase('run');
        coach.tone('go');
        coach.say('Go');
      }, 3000),
    );
  }

  function stop() {
    const sec = Math.round(((Date.now() - startAt) / 1000) * 10) / 10;
    setResult(sec);
    setPhase('result');
    const fast = sec < SPRINT_GOAL_SEC;
    coach.tone('done');
    coach.say(fast ? `${spokenSprint(sec)}. Under a minute!` : `${spokenSprint(sec)}.`);
  }

  const running = ((pausedAt ?? now) - startAt) / 1000;

  return (
    <div className="sprint">
      {phase === 'ready' && (
        <>
          <div className="sprint-clock muted">0.0</div>
          <button className="sprint-btn go" onClick={start}>
            START
          </button>
        </>
      )}
      {phase === 'count' && (
        <>
          <div className="sprint-clock accent-text">{count}</div>
          <button className="sprint-btn go" disabled>
            Get set…
          </button>
        </>
      )}
      {phase === 'run' && (
        <>
          <div className={`sprint-clock ${running >= SPRINT_GOAL_SEC ? 'over' : ''}`}>{fmtSprint(running)}</div>
          <button className="sprint-btn stop" onClick={stop}>
            STOP
          </button>
        </>
      )}
      {phase === 'result' && (
        <div className={`sprint-result ${result < SPRINT_GOAL_SEC ? 'win' : ''}`}>
          {result < SPRINT_GOAL_SEC && <div className="sprint-reward">🔥</div>}
          <div className="sprint-clock">{fmtSprint(result)}</div>
          <div className="sprint-msg">
            {result < SPRINT_GOAL_SEC ? 'Under a minute!' : `Goal is under 1:00`}
            {best !== null && result < best ? ' · New best' : ''}
          </div>
        </div>
      )}

      <div className="sprint-splits">
        {[...times, ...(phase === 'result' ? [result] : [])].map((t, i, all) => (
          <span key={i} className={t < SPRINT_GOAL_SEC ? 'under' : ''}>
            {i + 1}: <strong>{fmtSprint(t)}</strong>
            {t === Math.min(...all) && all.length > 1 ? ' ★' : ''}
          </span>
        ))}
        {times.length === 0 && phase !== 'result' && <span className="muted">Goal: under 1:00</span>}
      </div>
    </div>
  );
}
