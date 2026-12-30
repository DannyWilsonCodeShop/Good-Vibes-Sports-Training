import { useState } from 'react';
import { OpenPlayFocus } from './OpenPlay';
import { HOOPS_SECTIONS } from '../data/basketball';
import { buildHoops } from '../engine/session';
import { unlockAudio } from '../coach/audio';
import { begin } from '../engine/wizard';
import { newId, type AppData } from '../store';
import { DrillsIcon, OpenPlayIcon } from '../components/Icons';

export function HoopsSetup({ data, onBack, startOpenPlay }: { data: AppData; onBack: () => void; startOpenPlay?: boolean }) {
  // `startOpenPlay`: a planned Open play opens its focus question directly.
  const [mode, setMode] = useState<'choice' | 'drills' | 'openplay'>(startOpenPlay ? 'openplay' : 'choice');
  function start() {
    unlockAudio();
    const now = new Date();
    data.setActive(begin(buildHoops({ id: newId(), now }), now.getTime()));
  }
  if (mode === 'openplay') return <OpenPlayFocus data={data} onBack={() => setMode('choice')} />;
  if (mode === 'drills') {
    return (
      <>
        <button className="link back" onClick={() => setMode('choice')}>
          ‹ Back
        </button>
        <h1>Skill development drills</h1>
        <p className="muted" style={{ marginTop: 0 }}>
          {HOOPS_SECTIONS.length} sections
        </p>
        <div className="card section-grid">
          {HOOPS_SECTIONS.map((s, i) => (
            <div key={s.key} className="section-cell">
              <span className="muted">{i + 1}</span> {s.name.replace(/ \((stand|wall|floor)\)/, '')}
            </div>
          ))}
        </div>
        <p className="center muted small">Speak positively. Emphasize fun, hard work and teamwork.</p>
        <button className="primary big" onClick={start}>
          Start drills
        </button>
      </>
    );
  }
  return (
    <div className="hoops-choice">
      <button className="link back" onClick={onBack}>
        ‹ Back
      </button>
      <h1>Basketball</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        What are we doing today?
      </p>
      <div className="choice-cards">
        <button className="card choice-card" onClick={() => setMode('drills')}>
          <span className="choice-icon">
            <DrillsIcon size={64} strokeWidth={1.5} />
          </span>
          <span className="choice-title">Skill development drills</span>
          <span className="muted small">The camp routine, checklist style</span>
        </button>
        <button className="card choice-card" onClick={() => setMode('openplay')}>
          <span className="choice-icon">
            <OpenPlayIcon size={64} strokeWidth={1.5} />
          </span>
          <span className="choice-title">Open play</span>
          <span className="muted small">Pickup games with a timer, breaks and notes</span>
        </button>
      </div>
    </div>
  );
}
