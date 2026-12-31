import { useEffect, useRef, useState } from 'react';
import { SingleArt } from '../components/ExerciseArt';
import { InfoButton, InfoSheet } from '../components/InfoSheet';
import { POSE_BY_KEY, YOGA_MOVE_SEC, YOGA_SWITCH_SEC, type YogaPose } from '../data/yoga';
import { elapsedMs, flowFor, pauseYoga, resumeYoga, skipPose, stepStart, yogaAt, type YogaPhase } from '../engine/yoga';
import type { Session } from '../engine/types';
import { fmtClock } from '../format';
import { endTimer, showTimer } from '../liveActivity';
import { setKeepAwake, tapHaptic } from '../native';
import type { AppData } from '../store';
import { useCoach, useNow } from './Wizard';
import { yogaCues } from '../coach/cues';

/** The side a two-sided step is on: the first hold is the right side, the second the left. */
const SIDE_NAME = { 1: 'Right', 2: 'Left' } as const;

/** Pose info pop-up: name, body areas, why, how, form tips. Movement and form only. */
export function YogaPoseInfo({ pose, onClose }: { pose: YogaPose; onClose: () => void }) {
  return (
    <InfoSheet
      title={pose.name}
      sections={[
        { heading: 'Focus', chips: pose.focus },
        { heading: 'Why use it', body: pose.why },
        { heading: "How it's done", items: pose.how, ordered: true },
        { heading: 'Form tips', items: pose.tips },
      ]}
      footer="Based on traditional yoga poses."
      onClose={onClose}
    />
  );
}

/** Guided yoga flow. All timing comes from the wall clock and the persisted `session.yoga`. */
export function YogaPlayer({ data, session, onFinish, onLeave }: { data: AppData; session: Session; onFinish: () => void; onLeave: () => void }) {
  const yoga = session.yoga!;
  const flow = flowFor(yoga.kind);
  const coach = useCoach(data, yoga.pausedAt !== undefined);
  const now = useNow(250);
  const [info, setInfo] = useState(false);
  const said = useRef<Set<string>>(new Set());
  const finished = useRef(false);

  const paused = yoga.pausedAt !== undefined;
  const elapsed = elapsedMs(yoga, now);
  const pos = yogaAt(flow, elapsed / 1000);
  const { index, phase, side, left, remaining } = pos;
  const step = flow[index];
  const pose = POSE_BY_KEY[step.pose];
  const poseName = pose?.name ?? step.pose;
  const done = phase === 'done';
  const two = step.sides === 2;

  // Seconds into the step where the current phase starts and how long it lasts.
  const offsets: Record<Exclude<YogaPhase, 'done'>, [number, number]> = {
    move: [0, YOGA_MOVE_SEC],
    hold1: [YOGA_MOVE_SEC, step.seconds],
    switch: [YOGA_MOVE_SEC + step.seconds, YOGA_SWITCH_SEC],
    hold2: [YOGA_MOVE_SEC + step.seconds + YOGA_SWITCH_SEC, step.seconds],
  };
  const [phaseOffset, phaseLen] = done ? [0, 1] : offsets[phase];
  const phaseEndMs = (stepStart(flow, index) + phaseOffset + phaseLen) * 1000;
  const leftMs = Math.max(0, phaseEndMs - elapsed);
  const frac = done ? 1 : Math.min(1, Math.max(0, 1 - leftMs / (phaseLen * 1000)));

  const sideLabel = phase === 'switch' ? 'Switch sides' : phase === 'move' ? (two ? 'Right side first' : 'Move into position') : two ? `${SIDE_NAME[side]} side` : '';
  const next = flow[index + 1];
  const nextName = next ? (POSE_BY_KEY[next.pose]?.name ?? next.pose) : null;

  useEffect(() => {
    setKeepAwake(true);
    document.body.classList.add('no-scroll');
    return () => {
      setKeepAwake(false);
      coach.stop();
      endTimer();
      document.body.classList.remove('no-scroll');
    };
  }, []);

  // Lock Screen / Dynamic Island: the pose name counting down to the end of the hold, or "Paused".
  useEffect(() => {
    if (done) return;
    const at = Date.now();
    if (paused) {
      showTimer({ workout: session.title, title: 'Paused', detail: poseName, mode: 'paused', start: at });
    } else {
      const end = at + Math.max(0, phaseEndMs - elapsedMs(yoga, at));
      showTimer({ workout: session.title, title: poseName, detail: sideLabel, mode: 'rest', start: end - phaseLen * 1000, end });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, phase, paused, done]);

  // Coach: each cue once per step/phase. A reload starts with an empty set, so the current pose is said once.
  useEffect(() => {
    if (paused || finished.current) return;
    const cue = (id: string, fn: () => void) => {
      if (said.current.has(id)) return;
      said.current.add(id);
      fn();
    };
    if (done) {
      finished.current = true;
      onFinish();
      return;
    }
    if (phase === 'switch') {
      said.current.add(`start-${index}`); // the pose was already announced; the second hold does not repeat it
      cue(`switch-${index}`, () => coach.cue('switch-sides'));
    } else {
      cue(`start-${index}`, () => {
        coach.sequence(
          yogaCues(step.pose, {
            phase,
            sides: step.sides,
            side,
            includeMoveInstruction: index === 0,
            closingOms: step.cue === 'Three closing Oms',
          }),
        );
      });
      if ((phase === 'hold1' || phase === 'hold2') && left <= 3 && left > 0) cue(`tick-${index}-${phase}-${left}`, () => coach.tone('tick'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, phase, left, paused, done]);

  const save = (next: typeof yoga) => data.setActive({ ...session, yoga: next });
  const togglePause = () => {
    tapHaptic();
    coach.stop();
    coach.cue(paused ? 'resumed' : 'paused');
    save(paused ? resumeYoga(yoga, Date.now()) : pauseYoga(yoga, Date.now()));
  };
  const skip = () => {
    tapHaptic();
    save(skipPose(yoga, flow, Date.now()));
  };

  return (
    <div className="yoga-player">
      <div className="row yoga-top">
        <button className="link back" onClick={onLeave}>
          ‹ Leave for now
        </button>
        {pose && <InfoButton label={`About ${poseName}`} onClick={() => setInfo(true)} />}
      </div>
      <div className="yoga-body">
        <SingleArt key={step.pose} artKey={pose?.art ?? step.pose} name={poseName} mirror={!!pose?.mirror && side === 2} />
        <h1 className="yoga-name">{poseName}</h1>
        <div className="yoga-note muted small">{step.note ?? '\u00a0'}</div>
        <div className="yoga-side">{sideLabel || '\u00a0'}</div>
        <div className="yoga-clock" aria-label="Time left in this hold" style={paused ? { opacity: 0.65 } : undefined}>
          {fmtClock(left)}
        </div>
        <div className="stretch-bar yoga-bar">
          <div style={{ width: `${frac * 100}%` }} />
        </div>
        <div className="yoga-next muted small">{nextName ? `Next: ${nextName}` : 'Last pose'}</div>
        <div className="yoga-remaining muted tiny">{fmtClock(remaining)} left</div>
      </div>
      <div className="yoga-actions">
        <button className="primary big" onClick={togglePause}>
          {paused ? 'Resume' : 'Pause'}
        </button>
        <button className="secondary" onClick={skip}>
          Skip pose
        </button>
      </div>
      {paused && !done && (
        <div className="paused-panel" role="dialog" aria-label="Paused">
          <h1>Paused</h1>
          <p className="muted">{session.title}. The clocks are stopped.</p>
          <div className="paused-actions">
            <button className="primary big" onClick={togglePause}>
              Resume
            </button>
            <button className="secondary" onClick={onFinish}>
              End workout
            </button>
          </div>
        </div>
      )}
      {info && pose && <YogaPoseInfo pose={pose} onClose={() => setInfo(false)} />}
    </div>
  );
}
