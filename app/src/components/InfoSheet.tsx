import type { CaliExercise } from '../data/calisthenics';
export interface InfoSection {
  heading: string;
  body?: string;
  items?: string[];
  ordered?: boolean;
  chips?: string[];
}

export function InfoSheet({ title, subtitle, sections, footer, onClose }: { title: string; subtitle?: string; sections: InfoSection[]; footer?: string; onClose: () => void }) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet info-sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        <h2 style={{ fontSize: '1.3rem', marginBottom: 2 }}>{title}</h2>
        {subtitle && <p className="muted small" style={{ marginTop: 0 }}>{subtitle}</p>}
        {sections.map((s) => (
          <section key={s.heading} className="info-section">
            <div className="caps accent-text">{s.heading}</div>
            {s.body && <p className="info-body">{s.body}</p>}
            {s.items && (s.ordered ? (
              <ol className="info-list">{s.items.map((x, i) => <li key={i}>{x}</li>)}</ol>
            ) : (
              <ul className="info-list">{s.items.map((x, i) => <li key={i}>{x}</li>)}</ul>
            ))}
            {s.chips && (
              <div className="info-chips">
                {s.chips.map((c) => <span key={c} className="info-chip">{c}</span>)}
              </div>
            )}
          </section>
        ))}
        {footer && <p className="muted tiny info-footer">{footer}</p>}
        <button className="secondary" style={{ marginTop: 12 }} onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}

/** The counts in the data start with "1. ", "2. "; the ordered list adds its own numbers. */
const stripCount = (s: string) => s.replace(/^\d+\.\s*/, '');
/** Info pop-up for one calisthenics exercise. */
export function CaliExerciseInfo({ ex, onClose }: { ex: CaliExercise; onClose: () => void }) {
  return (
    <InfoSheet
      title={ex.name}
      subtitle={`${ex.cadence} cadence`}
      sections={[
        { heading: 'Focus', chips: ex.focus },
        { heading: 'Why use it', body: ex.why },
        { heading: "How it's done", items: ex.how.map(stripCount), ordered: true },
        { heading: 'Form tips', items: ex.tips },
      ]}
      footer="Based on U.S. Army Field Manual FM 7-22."
      onClose={onClose}
    />
  );
}
export function InfoButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className="info-btn"
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      i
    </button>
  );
}
