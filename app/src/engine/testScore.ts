// Fitness test scoring (pure). Tables: src/data/testScoreTables.ts (standard push-up, sit-up and 2-mile run point tables).
import { SCORE_TABLES } from '../data/testScoreTables';
import type { AgeGroup, ScoreSex } from './coach/types';

function repPoints(table: number[], reps: number): number {
  if (!Number.isFinite(reps) || reps <= 0) return 0;
  const n = Math.floor(reps);
  if (n >= table.length) return 100;
  return table[n];
}

export function pushupPoints(reps: number, ageGroup: AgeGroup, sex: ScoreSex): number {
  return repPoints(SCORE_TABLES[ageGroup][sex].pushups, reps);
}

export function situpPoints(reps: number, ageGroup: AgeGroup, sex: ScoreSex): number {
  return repPoints(SCORE_TABLES[ageGroup][sex].situps, reps);
}

/** A time scores the points of the first row whose seconds are >= the time (rounds up to the next listed time). */
export function runPoints(seconds: number, ageGroup: AgeGroup, sex: ScoreSex): number {
  if (!Number.isFinite(seconds) || seconds < 0) return 0;
  const rows = SCORE_TABLES[ageGroup][sex].run;
  for (const r of rows) if (r.seconds >= seconds) return r.points;
  return 0;
}

export interface RawTest {
  pushups: number | null;
  situps: number | null;
  runSeconds: number | null;
}

export interface TestScore {
  pushups: number;
  situps: number;
  run: number;
  total: number;
  eventsAt60: [boolean, boolean, boolean];
  totalAt180: boolean;
}

export function scoreTest(
  raw: RawTest,
  scoring: { ageGroup: AgeGroup; sex: ScoreSex } | null,
): TestScore | null {
  if (!scoring) return null;
  const { ageGroup, sex } = scoring;
  const pushups = raw.pushups == null ? 0 : pushupPoints(raw.pushups, ageGroup, sex);
  const situps = raw.situps == null ? 0 : situpPoints(raw.situps, ageGroup, sex);
  const run = raw.runSeconds == null ? 0 : runPoints(raw.runSeconds, ageGroup, sex);
  const total = pushups + situps + run;
  return {
    pushups,
    situps,
    run,
    total,
    eventsAt60: [pushups >= 60, situps >= 60, run >= 60],
    totalAt180: total >= 180,
  };
}

/** 975 → "16:15" */
export function formatRun(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

/** "mm:ss" → seconds, or null when not a valid time (seconds 00-59). */
export function parseRun(text: string): number | null {
  const m = /^\s*(\d{1,3}):([0-5]\d)\s*$/.exec(text);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}
