import type { TrainingType } from '../types';

export type Goal = 'strength' | 'muscle' | 'run' | 'sport' | 'general' | 'mobility' | 'habit';
export type Level = 'new' | 'some' | 'experienced';
/** 0 = Monday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type PlanType = TrainingType;
export type AgeGroup = '17-21' | '22-26' | '27-31' | '32-36' | '37-41' | '42-46' | '47-51' | '52-56' | '57-61' | '62+';
export type ScoreSex = 'male' | 'female';

export const AGE_GROUPS: readonly AgeGroup[] = ['17-21', '22-26', '27-31', '32-36', '37-41', '42-46', '47-51', '52-56', '57-61', '62+'];

/** Scoring age group for an age in years (under 17 counts as 17-21). */
export function ageGroupFor(age: number): AgeGroup {
  if (!Number.isFinite(age) || age <= 21) return '17-21';
  if (age >= 62) return '62+';
  return AGE_GROUPS[1 + Math.floor((Math.floor(age) - 22) / 5)];
}

export interface CoachProfile {
  v: 1;
  perWeek: number;
  goals: Goal[];
  level: { lifting: Level; running: Level; yoga: Level };
  days: Weekday[];
  backToBack: boolean;
  minutes: 30 | 45 | 60 | 90;
  equipment: { gym: boolean; dumbbells: boolean; court: boolean; route: boolean; mat: boolean };
  sport: { basketball: boolean; inSeason: boolean; learn?: boolean };
  avoid: PlanType[];
  skip: ('jumping' | 'floor' | 'running' | 'lifting')[];
  canRun20: boolean;
  yogaDay: boolean;
  adjust: boolean;
  /** null = skip scoring. */
  scoring: { ageGroup: AgeGroup; sex: ScoreSex } | null;
  /** Max 500 characters. */
  note?: string;
  /** Coach resume point. */
  step?: string;
  updatedAt: string;
}

export type Phase = 'foundation' | 'build' | 'peak' | 'taper' | 'test';

export interface PlannedWorkout {
  id: string;
  day: Weekday;
  kind: 'workout' | 'test' | 'checkin';
  type?: PlanType;
  intensity: 'hard' | 'moderate' | 'easy';
  minutes: number;
  variant?: 'short' | 'full' | 'drills' | 'open' | 'speed' | 'pre' | 'mid' | 'post';
  /** Old data only, ignored when read. The running drills are decided by planCaliDrills. */
  withRunDrills?: boolean;
  done?: string;
  moved?: boolean;
}

export interface ProgramWeek {
  programId: string;
  n: number;
  /** YYYY-MM-DD (a Monday). */
  weekStart: string;
  phase: Phase;
  focus: string;
  items: PlannedWorkout[];
  notes: string[];
  explanation?: string;
}

export interface Program {
  id: string;
  weeks: 12 | 26;
  startDate: string;
  firstWeekStart: string;
  status: 'active' | 'paused' | 'complete';
  pausedAt?: string;
  testChoice: 'before' | 'week1';
  createdAt: string;
  explanation?: string;
}

export interface FitnessTestRecord {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  kind: 'pre' | 'mid' | 'post' | 'practice';
  raw: { pushups: number | null; situps: number | null; runSeconds: number | null; runSource?: 'gps' | 'manual' };
  scoring: { ageGroup: AgeGroup; sex: ScoreSex } | null;
  points: { pushups: number; situps: number; run: number; total: number } | null;
  programId?: string;
}

export interface CheckInRecord {
  /** YYYY-MM-DD (a Monday) */
  weekStart: string;
  kind: 'start' | 'weekly' | 'end';
  bodyWeightId?: string;
  photoIds: string[];
  doneAt: string;
}

export interface PhotoRecord {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  angle: 'front' | 'side' | 'back';
  kind: 'start' | 'weekly' | 'end';
  /** S3 key: photos/<sub>/<id>.jpg */
  key: string;
  bytes: number;
  w: number;
  h: number;
  weekStart: string;
}

/** Defaults for skipped answers. */
export function defaultProfile(weeklyGoal: number): CoachProfile {
  const perWeek = Math.min(7, Math.max(1, Math.round(Number.isFinite(weeklyGoal) ? weeklyGoal : 3)));
  return {
    v: 1,
    perWeek,
    goals: ['general'],
    level: { lifting: 'some', running: 'some', yoga: 'some' },
    days: [0, 1, 2, 3, 4, 5, 6],
    backToBack: true,
    minutes: 45,
    equipment: { gym: false, dumbbells: false, court: false, route: false, mat: true },
    sport: { basketball: false, inSeason: false, learn: false },
    avoid: [],
    skip: [],
    canRun20: false,
    yogaDay: true,
    adjust: true,
    scoring: null,
    updatedAt: new Date().toISOString(),
  };
}

// Sort keys (same layout as the server's validate.ts).
export const COACH_PROFILE_SK = 'COACH#PROFILE';
export const COACH_PROGRAM_SK = 'COACH#PROGRAM';
export const COACH_WEEK_PREFIX = 'COACH#WEEK#';

export function programWeekSk(programId: string, n: number): string {
  return `${COACH_WEEK_PREFIX}${programId}#${String(n).padStart(2, '0')}`;
}
export function fitnessTestSk(t: Pick<FitnessTestRecord, 'date' | 'id'>): string {
  return `PTTEST#${t.date}#${t.id}`;
}
export function checkInSk(c: Pick<CheckInRecord, 'weekStart'>): string {
  return `CHECKIN#${c.weekStart}`;
}
export function photoSk(p: Pick<PhotoRecord, 'date' | 'id'>): string {
  return `PHOTO#${p.date}#${p.id}`;
}
