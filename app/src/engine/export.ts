/**
 * Export every record as one CSV a spreadsheet can open: one row per logged set, drill or
 * vertical-jump measurement, with dates on every row.
 */
import type { BodyWeight, JumpHeight, Session } from './types';
import { formatRun } from './testScore';
import { groupLabel } from '../data/calisthenics';
import type { CheckInRecord, FitnessTestRecord } from './coach/types';
import { breakMs, playMs } from './openplay';
import { GOALS } from './weightEngine';

const TYPE_LABEL = { strength: 'Strength', jump: 'Plyometrics', hoops: 'Basketball', run: 'Run', calisthenics: 'Calisthenics', yoga: 'Yoga' } as const;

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
  // Open play only; empty on every other row.
  'play_minutes',
  'break_minutes',
  'focus',
  'notes',
  // Fitness test rows only; empty on every other row.
  'test_kind',
  'pushups',
  'situps',
  'run_time',
  'points_pushups',
  'points_situps',
  'points_run',
  'points_total',
];

const mins = (ms: number) => Math.round(ms / 6000) / 10;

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

const TEST_LABEL = { pre: 'Pre-test', mid: 'Mid-test', post: 'Post-test', practice: 'Practice test' } as const;

export function recordsCsv(
  sessions: Session[],
  heights: JumpHeight[],
  bodyWeights: BodyWeight[] = [],
  tests: FitnessTestRecord[] = [],
  checkIns: CheckInRecord[] = [],
): string {
  const rows: string[][] = [];
  const finished = sessions.filter((s) => s.finishedAt).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  for (const s of finished) {
    const minutes = s.durationSec ? Math.round(s.durationSec / 60) : '';
    if (s.mode === 'openplay' && s.openPlay) {
      const { date, time } = local(s.startedAt);
      const op = s.openPlay;
      const fin = Date.parse(s.finishedAt ?? '');
      const stop = op.endedAt ?? (Number.isNaN(fin) ? op.startedAt : fin);
      rows.push(
        [date, time, 'Open play', s.title, '', '', '', '', '', '', '', '', '', '', s.startedAt, s.finishedAt ?? '', minutes, 'done', mins(playMs(op, stop)), mins(breakMs(op, stop)), op.focus ?? '', op.notes ?? ''].map(cell),
      );
      continue;
    }
    if (s.type === 'yoga') {
      const { date, time } = local(s.startedAt);
      const flow = s.yoga?.kind === 'short' ? 'Short flow' : 'Full flow';
      const poses = s.items.filter((it) => it.sets.length > 0).length;
      rows.push([date, time, 'Yoga', flow, '', '', '', '', '', '', '', '', '', '', s.startedAt, s.finishedAt ?? '', minutes, 'done', '', '', `${poses} poses`, ''].map(cell));
      continue;
    }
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
          groupLabel(it.group),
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
      if (it.warmup && it.warmup.reps > 0) rows.push(base('W', it.warmup.weight, it.warmup.reps, it.warmup.at, 'warm-up'));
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
  // Weigh-ins that belong to a weekly check-in are marked "check-in"; the others stay "measured".
  const checkInWeights = new Set(checkIns.map((c) => c.bodyWeightId).filter((x): x is string => !!x));
  for (const b of [...bodyWeights].sort((a, c) => a.date.localeCompare(c.date))) {
    rows.push([b.date, '', 'Body weight', 'Body weight', '', '', 'Body weight', '', b.weight, b.unit, b.weight, b.unit, '', '', '', '', '', checkInWeights.has(b.id) ? 'check-in' : 'measured'].map(cell));
  }
  // Fitness tests: one row each. Columns up to "status" keep their meaning (value = total points); the test columns are at the end.
  for (const t of [...tests].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))) {
    const p = t.points;
    rows.push(
      [
        t.date, '', 'Fitness test', TEST_LABEL[t.kind], '', '', '', '', '', '', p ? p.total : '', p ? 'points' : '', '', '', '', '', '', 'done',
        '', '', '', '',
        t.kind,
        t.raw.pushups ?? '',
        t.raw.situps ?? '',
        t.raw.runSeconds == null ? '' : formatRun(t.raw.runSeconds),
        p ? p.pushups : '',
        p ? p.situps : '',
        p ? p.run : '',
        p ? p.total : '',
      ].map(cell),
    );
  }
  // Sort all rows by date and time so the file reads in order.
  rows.sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1]));
  const pad = (r: string[]) => (r.length < CSV_HEADER.length ? [...r, ...Array<string>(CSV_HEADER.length - r.length).fill('')] : r);
  return [CSV_HEADER.join(','), ...rows.map((r) => pad(r).join(','))].join('\r\n') + '\r\n';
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
