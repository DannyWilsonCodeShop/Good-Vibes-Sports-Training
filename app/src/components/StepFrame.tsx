import type { ReactNode } from 'react';

/** One Setup question screen: Back, "Step N of M", Skip, progress bar, title, hint, body and one Continue button. */
export function StepFrame({
  n,
  of,
  title,
  hint,
  onBack,
  onSkip,
  skipLabel = 'Skip',
  onContinue,
  continueLabel = 'Continue',
  canContinue = true,
  busy = false,
  children,
}: {
  n: number;
  of: number;
  title: string;
  hint?: string;
  onBack: () => void;
  /** Left out for a step that cannot be skipped. */
  onSkip?: () => void;
  skipLabel?: string;
  onContinue: () => void;
  continueLabel?: string;
  canContinue?: boolean;
  busy?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="su">
      <div className="su-top">
        <button type="button" className="su-back" aria-label="Back" onClick={onBack}>
          ‹
        </button>
        <span className="su-step">{`STEP ${n} OF ${of}`}</span>
        {onSkip ? (
          <button type="button" className="su-skip" onClick={onSkip}>
            {skipLabel}
          </button>
        ) : (
          <span />
        )}
      </div>
      <div className="su-bar" role="progressbar" aria-valuemin={0} aria-valuemax={of} aria-valuenow={n} aria-label={`Step ${n} of ${of}`}>
        <span style={{ width: `${(n / of) * 100}%` }} />
      </div>
      <h1 className="su-title">{title}</h1>
      {hint && <p className="su-hint">{hint}</p>}
      <div className="su-body">{children}</div>
      <div className="su-foot">
        <button type="button" className="su-cta" disabled={!canContinue || busy} onClick={onContinue}>
          {busy ? 'SAVING…' : continueLabel.toUpperCase()}
        </button>
      </div>
    </div>
  );
}

/** A large tap card: white with a border; selected is mint with a teal border and a check. */
export function ChoiceCard({ on, onClick, title, line, grid = false }: { on: boolean; onClick: () => void; title: string; line?: string; grid?: boolean }) {
  return (
    <button type="button" className={`su-card ${on ? 'on' : ''} ${grid ? 'grid' : ''}`} aria-pressed={on} onClick={onClick}>
      <span className="su-card-text">
        <b>{title}</b>
        {line && <span>{line}</span>}
      </span>
      <span className="su-check" aria-hidden="true">
        {on && (
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        )}
      </span>
    </button>
  );
}

/** Compact chip (days, times, leave-outs). */
export function SuChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className={`su-chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  );
}

/** Compact segmented row: one choice of a few. */
export function SuSeg<T extends string | number>({ value, options, onPick, label }: { value: T | undefined; options: { id: T; label: string }[]; onPick: (v: T) => void; label: string }) {
  return (
    <div className="su-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.id)} type="button" className={value === o.id ? 'on' : ''} aria-pressed={value === o.id} onClick={() => onPick(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A bottom sheet over a step (per-day reminder times, start date, all answers). */
export function SetupSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet su-sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        <h2 className="su-sheet-title">{title}</h2>
        {children}
        <button type="button" className="su-cta" onClick={onClose}>
          DONE
        </button>
      </div>
    </div>
  );
}
