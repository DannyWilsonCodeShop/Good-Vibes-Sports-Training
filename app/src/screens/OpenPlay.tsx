import { useEffect, useState } from 'react';
import { SingleArt } from '../components/ExerciseArt';
import { speak, unlockAudio } from '../coach/audio';
import { breakMs, endBreak, finishOpenPlaySession, newOpenPlaySession, onBreak, OPEN_PLAY_FOCUS_MAX, OPEN_PLAY_NOTES_MAX, playMs, startBreak } from '../engine/openplay';
import type { Session } from '../engine/types';
import { fmtClock } from '../format';
import { endTimer, showTimer } from '../liveActivity';
import { setKeepAwake, tapHaptic } from '../native';
import { newId, type AppData } from '../store';
import { useNow } from './Wizard';

const say = (data: AppData, text: string) => {
  if (data.settings.voice) speak(text);
};

/** Step 1: the focus question. Start creates the session and makes it the active workout. */
export function OpenPlayFocus({ data, onBack }: { data: AppData; onBack: () => void }) {
  const [focus, setFocus] = useState('');
  function start(withFocus: boolean) {
    unlockAudio();
    const text = withFocus ? focus.trim() : '';
    data.setActive(newOpenPlaySession({ id: newId(), now: new Date(), focus: text || undefined }));
    say(data, text ? `Open play. Focus: ${text}.` : 'Open play. Have fun out there.');
  }
  return (
    <div className="op">
      <button className="link back" onClick={onBack}>
        ‹ Back
      </button>
      <h1>Open play</h1>
      <SingleArt artKey="open-play" name="Open play" />
      <label className="op-q" htmlFor="op-focus">
        What is going to be your focus as you play games today?
      </label>
      <textarea id="op-focus" className="op-text" maxLength={OPEN_PLAY_FOCUS_MAX} rows={4} value={focus} onChange={(e) => setFocus(e.target.value)} />
      <div className="muted tiny op-count">
        {focus.length} / {OPEN_PLAY_FOCUS_MAX}
      </div>
      <button className="primary big" onClick={() => start(true)}>
        Start
      </button>
      <button className="link" style={{ marginTop: 8 }} onClick={() => start(false)}>
        Skip
      </button>
    </div>
  );
}

/** Steps 2 and 3: the play clock with Break/Resume and Finish, then the notes question. */
export function OpenPlay({ data, session, onFinish, onDiscard, onHide }: { data: AppData; session: Session; onFinish: (done: Session) => void; onDiscard: () => void; onHide: () => void }) {
  const op = session.openPlay!;
  const now = useNow(250);
  const [frozen, setFrozen] = useState<number | null>(null); // set when Finish is tapped: the notes step
  const [notes, setNotes] = useState('');
  const [confirm, setConfirm] = useState(false);
  const paused = onBreak(op);
  const t = frozen ?? now;
  const play = Math.floor(playMs(op, t) / 1000);
  const brk = Math.floor(breakMs(op, t) / 1000);
  const lastBreak = op.breaks[op.breaks.length - 1];
  const current = paused && lastBreak ? Math.floor((t - lastBreak.start) / 1000) : 0;

  useEffect(() => {
    setKeepAwake(true);
    document.body.classList.add('no-scroll');
    return () => {
      setKeepAwake(false);
      endTimer();
      document.body.classList.remove('no-scroll');
    };
  }, []);

  // Lock Screen / Dynamic Island: play time counting up, or the break time while on break.
  useEffect(() => {
    if (frozen !== null) return;
    const at = Date.now();
    showTimer({
      workout: 'Open play',
      title: paused ? 'Break' : 'Open play',
      detail: op.focus ?? '',
      mode: 'exercise',
      start: paused && lastBreak ? lastBreak.start : at - playMs(op, at),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, op.breaks.length, frozen !== null]);

  function update(next: typeof op, line: string) {
    tapHaptic();
    data.setActive({ ...session, openPlay: next });
    say(data, line);
  }
  const toggleBreak = () => (paused ? update(endBreak(op, Date.now()), 'Back to it.') : update(startBreak(op, Date.now()), 'Break.'));
  const save = (withNotes: boolean) => {
    const text = withNotes ? notes.trim() : '';
    onFinish(finishOpenPlaySession(session, new Date(frozen ?? Date.now()), text || undefined));
  };

  if (frozen !== null) {
    return (
      <div className="wizard op">
        <h1>{fmtClock(play)} played</h1>
        <label className="op-q" htmlFor="op-notes">
          {op.focus ? 'How did it go with your focus today?' : 'How did it go today?'}
        </label>
        <textarea id="op-notes" className="op-text" maxLength={OPEN_PLAY_NOTES_MAX} rows={5} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <div className="muted tiny op-count">
          {notes.length} / {OPEN_PLAY_NOTES_MAX}
        </div>
        <button className="primary big" onClick={() => save(true)}>
          Save
        </button>
        <button className="link" style={{ marginTop: 8 }} onClick={() => save(false)}>
          Skip
        </button>
      </div>
    );
  }

  return (
    <div className="wizard op">
      <div className="row">
        <button className="link back" onClick={onHide}>
          ‹ Home
        </button>
        <button className="link danger" onClick={() => setConfirm(true)}>
          Discard
        </button>
      </div>
      <div className="wiz-body op-body">
        <div className="caps center">{paused ? 'Break' : 'Open play'}</div>
        <SingleArt artKey="open-play" name="Open play" />
        <div className="big-clock huge center" aria-label="Play time" style={paused ? { opacity: 0.65 } : undefined}>
          {fmtClock(play)}
        </div>
        {paused ? (
          <div className="center">
            <div className="muted small">Break</div>
            <div className="op-break" aria-label="Break time">
              {fmtClock(current)}
            </div>
          </div>
        ) : (
          op.focus && <p className="center muted op-focus">Focus: {op.focus}</p>
        )}
        {brk > 0 && !paused && <div className="center muted tiny">Breaks so far: {fmtClock(brk)}</div>}
        <div className="wiz-actions">
          <button className="primary big" onClick={toggleBreak}>
            {paused ? 'Resume' : 'Break'}
          </button>
          <button className="secondary" style={{ marginTop: 8 }} onClick={() => setFrozen(Date.now())}>
            Finish
          </button>
        </div>
      </div>
      {confirm && (
        <div className="overlay" onClick={() => setConfirm(false)}>
          <div className="sheet" role="alertdialog" aria-label="Confirm discard" onClick={(e) => e.stopPropagation()}>
            <div className="grabber" />
            <h2 style={{ fontSize: '1.3rem' }}>Discard this workout?</h2>
            <p className="muted small">Nothing from Open play will be saved.</p>
            <button className="primary danger-fill" onClick={onDiscard}>
              Discard
            </button>
            <button className="secondary" style={{ marginTop: 8 }} onClick={() => setConfirm(false)}>
              Keep workout
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
