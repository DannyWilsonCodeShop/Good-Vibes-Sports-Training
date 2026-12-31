/**
 * Workout reminders for the next 14 days (Requirement 23). Pure: callers pass `now`; nothing here reads a clock or storage.
 * Wording is about the schedule only: no health claims, no promised results, no guilt.
 */
import { BRAND_NAME } from '../brand';
import type { Session } from './types';
import { dayIndex, weekFor } from './coach/adapt';
import { displayWeeks, itemName } from './coach/myProgram';
import { addDays } from './coach/program';
import type { CheckInRecord, FitnessTestRecord, PlannedWorkout, Program, ProgramWeek, Weekday } from './coach/types';

export interface WorkoutReminderSettings {
  on: boolean;
  /** 'HH:MM', 24 hour. */
  time: string;
  /** A different time for single training days (0 = Monday). */
  perDay?: Partial<Record<Weekday, string>>;
}

export interface Reminder {
  /** Local date, YYYY-MM-DD. */
  date: string;
  hour: number;
  minute: number;
  title: 'Time to train';
  body: string;
  /** Same as `date`; names the day this reminder belongs to (used for cancel and the tap target). */
  dayKey: string;
}

export interface ReminderInput {
  program?: Program;
  weeks: ProgramWeek[];
  sessions: Session[];
  checkIns?: CheckInRecord[];
  tests?: FitnessTestRecord[];
  /** Training days from the Coach answers (0 = Monday). Used when there is no Program. */
  profileDays: Weekday[];
  settings?: WorkoutReminderSettings;
  now: Date;
}

export const REMINDER_DAYS = 14;
export const NO_PROGRAM_BODY = `Your training day. Open ${BRAND_NAME} to pick a workout.`;

/** 'HH:MM' to hour and minute, or null when it is not a valid 24 hour time. */
export function parseTime(t: string | undefined): { hour: number; minute: number } | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t ?? '');
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  return hour <= 23 && minute <= 59 ? { hour, minute } : null;
}

/** "5:30 PM" for 'HH:MM' (empty for an invalid time). */
export function timeLabel(t: string | undefined): string {
  const p = parseTime(t);
  if (!p) return '';
  const h12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
  return `${h12}:${String(p.minute).padStart(2, '0')} ${p.hour < 12 ? 'AM' : 'PM'}`;
}

/** Monday = 0 weekday of a YYYY-MM-DD date. */
export function weekdayOf(date: string): Weekday {
  const [y, m, d] = date.split('-').map(Number);
  return ((new Date(y, m - 1, d).getDay() + 6) % 7) as Weekday;
}

function ymd(now: Date): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** The reminders to schedule: at most one per day, each after `now`, none when off, paused or complete. */
export function workoutReminders(input: ReminderInput): Reminder[] {
  const { program, weeks, sessions, checkIns = [], tests = [], profileDays, settings, now } = input;
  if (!settings || !settings.on) return [];
  const base = parseTime(settings.time);
  if (!base) return [];
  if (program && program.status !== 'active') return [];
  const shown = program
    ? displayWeeks(
        weeks.filter((w) => w.programId === program.id),
        sessions,
        tests,
        checkIns,
      )
    : [];
  const today = ymd(now);
  const out: Reminder[] = [];
  for (let i = 0; i < REMINDER_DAYS; i++) {
    const date = addDays(today, i);
    const wd = weekdayOf(date);
    const at = parseTime(settings.perDay?.[wd]) ?? base;
    const [y, m, d] = date.split('-').map(Number);
    if (new Date(y, m - 1, d, at.hour, at.minute, 0).getTime() <= now.getTime()) continue;
    let body: string | null = null;
    if (!program) {
      if (profileDays.includes(wd)) body = NO_PROGRAM_BODY;
    } else {
      body = programBody(shown, date, date === today);
    }
    if (body) out.push({ date, hour: at.hour, minute: at.minute, title: 'Time to train', body, dayKey: date });
  }
  return out;
}

function programBody(shown: ProgramWeek[], date: string, isToday: boolean): string | null {
  const week = weekFor(shown, date);
  if (!week) return null;
  const idx = dayIndex(week.weekStart, date);
  // A test planned for the day (today also counts a test that is late and not taken yet).
  const hasTest = week.items.some((it) => it.kind === 'test' && !it.done && (it.day === idx || (isToday && it.day < idx)));
  const todays = week.items.filter((it) => it.kind === 'workout' && it.day === idx).sort((a, b) => a.id.localeCompare(b.id));
  const workout: PlannedWorkout | undefined = todays.find((it) => !it.done);
  if (!hasTest && !workout) return null;
  const checkIn = week.items.some((it) => it.kind === 'checkin' && !it.done && (isToday ? it.day <= idx : it.day === idx));
  const main = hasTest ? 'Today: Physical Fitness Test' : `Today: ${itemName(workout as PlannedWorkout)}, up to ${(workout as PlannedWorkout).minutes} min`;
  return checkIn ? `${main} · Weekly check-in today` : main;
}

/** Coach summary row: "Reminders: 5:30 PM (Tue 7:00 AM)" or "Reminders: off". */
const SHORT_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export function reminderSummary(s: WorkoutReminderSettings | undefined, days?: Weekday[]): string {
  return `Reminders: ${reminderValue(s, days)}`;
}
/** "5:30 PM (Tue 7:00 AM)" or "off". */
export function reminderValue(s: WorkoutReminderSettings | undefined, days?: Weekday[]): string {
  if (!s || !s.on || !parseTime(s.time)) return 'off';
  const extra = (Object.keys(s.perDay ?? {}) as unknown as string[])
    .map(Number)
    .filter((d) => d >= 0 && d <= 6 && (!days || days.includes(d as Weekday)) && parseTime(s.perDay?.[d as Weekday]) && s.perDay?.[d as Weekday] !== s.time)
    .sort((a, b) => a - b)
    .map((d) => `${SHORT_DAYS[d]} ${timeLabel(s.perDay?.[d as Weekday])}`);
  return `${timeLabel(s.time)}${extra.length ? ` (${extra.join(', ')})` : ''}`;
}
