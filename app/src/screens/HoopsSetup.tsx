import { HOOPS_SECTIONS } from '../data/basketball';
import { buildHoops } from '../engine/session';
import { unlockAudio } from '../coach/audio';
import { begin } from '../engine/wizard';
import { newId, type AppData } from '../store';

export function HoopsSetup({ data, onBack }: { data: AppData; onBack: () => void }) {
  function start() {
    unlockAudio();
    const now = new Date();
    data.setActive(begin(buildHoops({ id: newId(), now }), now.getTime()));
  }
  return (
    <>
      <button className="link back" onClick={onBack}>
        ‹ Back
      </button>
      <h1>Basketball</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        Camp routine · {HOOPS_SECTIONS.length} sections
      </p>
      <div className="card">
        {HOOPS_SECTIONS.map((s, i) => (
          <div key={s.key} className="plan-row">
            <span>
              {i + 1}. {s.name}
            </span>
            <span className="muted small">{s.drills.length}</span>
          </div>
        ))}
      </div>
      <p className="center muted small">Speak positively. Emphasize fun, hard work and teamwork.</p>
      <button className="primary big" onClick={start}>
        Start
      </button>
    </>
  );
}
