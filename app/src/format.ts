/** Dates are always shown with the weekday, month, day and year so long-term history stays clear. */

function parse(iso: string): Date {
  // Plain YYYY-MM-DD means a local calendar day, not UTC midnight.
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00`) : new Date(iso);
}

export function fmtDate(iso: string): string {
  return parse(iso).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

export function fmtShort(iso: string): string {
  return parse(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function fmtDayShort(iso: string): string {
  return parse(iso).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export function fmtClock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

export function fmtMinutes(sec: number): string {
  return `${Math.max(1, Math.round(sec / 60))} min`;
}

export function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
