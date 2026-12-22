/**
 * Export every record as one CSV a spreadsheet can open: one row per logged set, drill or
 * vertical-jump measurement, with dates on every row.
 */
import type { JumpHeight, Session } from './types';
import { GOALS } from './weightEngine';

const TYPE_LABEL = { strength: 'Strength', jump: 'Plyometrics', hoops: 'Basketball', run: 'Run' } as const;

export const CSV_HEADER = [
  'date',
  'time',
  'training',
  'workout',
  'goal',
  'group',
  'exercise',
  'set',
  'weight',
  'unit',
  'value',
  'value_type',
  'target_reps',
  'exercise_time_sec',
  'exercise_started',
  'exercise_ended',
  'workout_minutes',
  'status',
];

function cell(v: unknown): string {
  const s = v === undefined || v === null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function local(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return { date, time };
}

const VALUE_TYPE: Record<string, string> = {
  weighted: 'reps',
  bodyweight: 'reps',
  reps: 'reps',
  timed: 'seconds',
  seconds: 'seconds',
  count: 'makes',
  check: 'done',
};

export function recordsCsv(sessions: Session[], heights: JumpHeight[]): string {
  const rows: string[][] = [];
  const finished = sessions.filter((s) => s.finishedAt).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  for (const s of finished) {
    const minutes = s.durationSec ? Math.round(s.durationSec / 60) : '';
    if (s.type === 'run' && s.runData) {
      const { date, time } = local(s.startedAt);
      const r = s.runData;
      const unitM = r.unit === 'mi' ? 1609.344 : 1000;
      const dist = Math.round((r.distanceM / unitM) * 100) / 100;
      rows.push([date, time, 'Run', s.title, '', '', 'Run', '', '', r.unit, dist, r.unit, '', s.durationSec ?? '', s.startedAt, s.finishedAt ?? '', minutes, 'done'].map(cell));
      r.splits.forEach((sec, i) =>
        rows.push([date, time, 'Run', s.title, '', 'Splits', `${r.unit === 'mi' ? 'Mile' : 'Km'} ${i + 1}`, String(i + 1), '', '', sec, 'seconds', '', sec, '', '', minutes, 'split'].map(cell)),
      );
      continue;
    }
    for (const it of s.items) {
      const base = (set: string, weight: unknown, value: unknown, at: string, status: string) => {
        const { date, time } = local(at);
        return [
          date,
          time,
          TYPE_LABEL[s.type],
          s.title,
          s.goal ? GOALS[s.goal].label : '',
          it.group,
          it.name,
          set,
          weight,
          it.tracking === 'weighted' ? (s.unit ?? '') : '',
          value,
          VALUE_TYPE[it.tracking] ?? '',
          it.targetReps ?? '',
          it.activeSec,
          it.startedAt ?? '',
          it.endedAt ?? '',
          minutes,
          status,
        ].map(cell);
      };
      if (it.sets.length === 0) {
        rows.push(base('', '', '', s.startedAt, 'skipped'));
        continue;
      }
      it.sets.forEach((x, i) => {
        rows.push(base(String(i + 1), it.tracking === 'weighted' ? x.weight : '', x.reps, x.at, 'done'));
      });
    }
  }
  for (const h of [...heights].sort((a, b) => a.date.localeCompare(b.date))) {
    rows.push(
      [h.date, '', 'Plyometrics', 'Vertical jump', '', '', 'Vertical jump', '', '', '', h.inches, 'inches', '', '', '', '', '', 'measured'].map(cell),
    );
  }
  // Sort all rows by date and time so the file reads in order.
  rows.sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1]));
  return [CSV_HEADER.join(','), ...rows.map((r) => r.join(','))].join('\r\n') + '\r\n';
}

/** Save a file: the iPhone share sheet when available (Save to Files, AirDrop, email), else a download. */
export async function saveFile(name: string, mime: string, content: string): Promise<void> {
  const file = new File([content], name, { type: mime });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
    try {
      await navigator.share({ files: [file], title: name });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
