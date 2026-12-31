import { useEffect, useRef } from 'react';
import { stretchCue } from '../coach/cues';
import { STRETCH_HOLD_SEC, STRETCH_READY_SEC, STRETCH_SWITCH_SEC, type StretchStep } from '../data/exercises';
import type { Coach } from './Wizard';
import { useActiveMs } from './useActiveMs';

interface Phase {
  kind: 'ready' | 'hold' | 'switch';
  sec: number;
  side?: 0 | 1;
}

/** Get ready (10 s) -> side 1 hold (30 s) -> switch (5 s) -> side 2 hold (30 s) -> done. */
export const STRETCH_PHASES: Phase[] = [
  { kind: 'ready', sec: STRETCH_READY_SEC },
  { kind: 'hold', sec: STRETCH_HOLD_SEC, side: 0 },
  { kind: 'switch', sec: STRETCH_SWITCH_SEC },
  { kind: 'hold', sec: STRETCH_HOLD_SEC, side: 1 },
];

/** Which phase is running `el` seconds in, and how many seconds are left in it (index = length when done). */
export function stretchAt(el: number): { index: number; left: number; frac: number } {
  let t = el;
  for (let i = 0; i < STRETCH_PHASES.length; i++) {
    const p = STRETCH_PHASES[i];
    if (t < p.sec) return { index: i, left: Math.ceil(p.sec - t), frac: t / p.sec };
    t -= p.sec;
  }
  return { index: STRETCH_PHASES.length, left: 0, frac: 1 };
}

/** Guided stretch. Starts on its own; Done (below) still skips ahead at any time. */
export function StretchGuide({ stretch, coach, onDone, paused = false }: { stretch: StretchStep; coach: Coach; onDone: () => void; paused?: boolean }) {
  const activeMs = useActiveMs(paused);
  const said = useRef<Set<string>>(new Set());
  const finished = useRef(false);
  const { index, left, frac } = stretchAt(activeMs / 1000);
  const phase = STRETCH_PHASES[index];

  const cue = (id: string, fn: () => void) => {
    if (said.current.has(id)) return;
    said.current.add(id);
    fn();
  };
  useEffect(() => {
    if (paused) return;
    if (!phase) {
      if (!finished.current) {
        finished.current = true;
        coach.tone('done');
        coach.cue('done');
        onDone();
      }
      return;
    }
    if (phase.kind === 'ready') cue('start-0', () => {
      const recorded = stretchCue(stretch.art, 'ready');
      if (recorded) coach.cue(recorded);
    });
    if (phase.kind === 'hold') {
      cue(`start-${index}`, () => {
        coach.tone('go');
        const recorded = stretchCue(stretch.art, (phase.side ?? 0) === 0 ? 'first' : 'second');
        if (recorded) coach.cue(recorded);
      });
    }
    if (phase.kind === 'switch') cue(`start-${index}`, () => {
      const recorded = stretchCue(stretch.art, 'switch');
      if (recorded) coach.cue(recorded);
    });
    if (left <= 3 && left > 0) cue(`tick-${index}-${left}`, () => coach.tone('tick'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, left, paused]);

  const label = !phase
    ? 'Done'
    : phase.kind === 'ready'
      ? `Get ready · ${stretch.positions[0]} first`
      : phase.kind === 'switch'
        ? `Switch · ${stretch.positions[1]} next`
        : stretch.positions[phase.side ?? 0];

  return (
    <div className="stretch-guide">
      <div className="stretch-pos">
        {phase?.kind === 'hold' ? (
          <>
            {label} <span className="muted">· {(phase.side ?? 0) + 1} of 2</span>
          </>
        ) : (
          <span className="muted">{label}</span>
        )}
      </div>
      <div className={`stretch-clock ${phase?.kind === 'hold' ? '' : 'ready'}`}>{phase?.kind === 'hold' ? `0:${String(left).padStart(2, '0')}` : left}</div>
      <div className="stretch-bar">
        <div className={phase?.kind === 'hold' ? '' : 'muted-bar'} style={{ width: `${Math.min(1, frac) * 100}%` }} />
      </div>
      <div className="stretch-steps">
        <span className={index > 1 ? 'on' : ''} />
        <span className={index > 3 ? 'on' : ''} />
      </div>
    </div>
  );
}
