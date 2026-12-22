import { useEffect, useRef, useState } from 'react';
import { STRETCH_HOLD_SEC, type StretchStep } from '../data/exercises';
import type { Coach } from './Wizard';

/**
 * Guided stretch: get ready (3 s) -> position 1 hold -> "switch" -> position 2 hold -> done.
 * Starts on its own; Done (below) still skips ahead at any time.
 */
export function StretchGuide({ stretch, coach, onDone }: { stretch: StretchStep; coach: Coach; onDone: () => void }) {
  const READY = 3;
  const total = READY + STRETCH_HOLD_SEC * 2;
  const [t0] = useState(() => Date.now());
  const [now, setNow] = useState(Date.now());
  const said = useRef<Set<string>>(new Set());
  const finished = useRef(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  const el = (now - t0) / 1000;
  const phase = el < READY ? 0 : el < READY + STRETCH_HOLD_SEC ? 1 : el < total ? 2 : 3;
  const phaseStart = phase === 1 ? READY : phase === 2 ? READY + STRETCH_HOLD_SEC : 0;
  const left = phase === 0 ? Math.ceil(READY - el) : Math.max(0, Math.ceil(STRETCH_HOLD_SEC - (el - phaseStart)));

  // Cues once each: position calls, last-3-second ticks, switch and done.
  const cue = (id: string, fn: () => void) => {
    if (said.current.has(id)) return;
    said.current.add(id);
    fn();
  };
  useEffect(() => {
    if (phase === 1) cue('p1', () => {
      coach.tone('go');
      coach.say(`${stretch.positions[0]}. Hold.`);
    });
    if (phase === 2) cue('p2', () => {
      coach.tone('go');
      coach.say(`Switch. ${stretch.positions[1]}.`);
    });
    if ((phase === 1 || phase === 2) && left <= 3 && left > 0) cue(`t${phase}-${left}`, () => coach.tone('tick'));
    if (phase === 3 && !finished.current) {
      finished.current = true;
      coach.tone('done');
      onDone();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, left]);

  const holdFrac = phase === 0 ? 0 : (el - phaseStart) / STRETCH_HOLD_SEC;
  return (
    <div className="stretch-guide">
      <div className="stretch-pos">
        {phase === 0 ? (
          <span className="muted">Get ready · {stretch.positions[0]} first</span>
        ) : (
          <>
            {stretch.positions[Math.min(phase, 2) - 1]} <span className="muted">· {Math.min(phase, 2)} of 2</span>
          </>
        )}
      </div>
      <div className={`stretch-clock ${phase === 0 ? 'ready' : ''}`}>{phase === 0 ? left : `0:${String(left).padStart(2, '0')}`}</div>
      <div className="stretch-bar">
        <div style={{ width: `${Math.min(1, holdFrac) * 100}%` }} />
      </div>
      <div className="stretch-steps">
        <span className={phase >= 2 ? 'on' : ''} />
        <span className={phase >= 3 ? 'on' : ''} />
      </div>
    </div>
  );
}
