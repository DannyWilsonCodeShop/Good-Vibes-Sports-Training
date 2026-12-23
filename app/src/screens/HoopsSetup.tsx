import { useState } from 'react';
import { OpenPlayFocus } from './OpenPlay';
import { HOOPS_SECTIONS } from '../data/basketball';
import { buildHoops } from '../engine/session';
import { unlockAudio } from '../coach/audio';
import { begin } from '../engine/wizard';
import { newId, type AppData } from '../store';

export function HoopsSetup({ data, onBack }: { data: AppData; onBack: () => void }) {
  const [openPlay, setOpenPlay] = useState(false);
  function start() {
    unlockAudio();
    const now = new Date();
    data.setActive(begin(buildHoops({ id: newId(), now }), now.getTime()));
  }
  if (openPlay) return <OpenPlayFocus data={data} onBack={() => setOpenPlay(false)} />;
  return (
    <>
      <button className="link back" onClick={onBack}>
        ‹ Back
      </button>
      <h1>Basketball</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        Camp routine · {HOOPS_SECTIONS.length} sections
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
        Start camp routine
      </button>
      <button className="secondary big" style={{ marginTop: 10, width: '100%' }} onClick={() => setOpenPlay(true)}>
        Open play
      </button>
    </>
  );
}
