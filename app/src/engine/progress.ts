import { EXERCISE_BY_ID } from '../data/exercises';
import { convert, strengthHistory } from './session';
import type { JumpHeight, Session } from './types';
import { GOALS, classify, estimateOneRepMax, type GoalId, type Unit } from './weightEngine';

export interface Point {
  /** ISO date-time of the entry. */
  date: string;
  value: number;
}

export interface ExerciseEntry {
  date: string;
  goal?: GoalId;
  /** Heaviest in-range weight, else heaviest weight (0 for bodyweight). */
  workingWeight: number;
  bestReps: number;
  estMax: number;
  sets: { weight: number; reps: number }[];
  activeSec: number;
}

/** One entry per workout for a strength exercise, oldest first, weights in `unit`. */
export function exerciseEntries(history: Session[], key: string, unit: Unit): ExerciseEntry[] {
  return strengthHistory(history, key)
    .map(({ session, item }) => {
      const sets = item.sets.map((s) => ({
        weight: Math.round(convert(s.weight, session.unit ?? unit, unit) * 10) / 10,
        reps: s.reps,
      }));
      const range = GOALS[session.goal ?? 'strength'].range;
      const inRange = sets.filter((s) => classify(s.reps, range) === 'stay');
      const pool = inRange.length ? inRange : sets;
      return {
        date: session.startedAt,
        goal: session.goal,
        workingWeight: Math.max(...pool.map((s) => s.weight)),
        bestReps: Math.max(...sets.map((s) => s.reps)),
        estMax: Math.round(Math.max(...sets.map((s) => estimateOneRepMax(s.weight, s.reps)))),
        sets,
        activeSec: item.activeSec,
      };
    })
    .reverse();
}

export interface ExerciseSummary {
  key: string;
  name: string;
  lastDate: string;
  latest: number;
  change: number;
  series: number[];
  weighted: boolean;
}

/** Every strength exercise that has history, most recently trained first. */
export function exerciseSummaries(history: Session[], unit: Unit): ExerciseSummary[] {
  const keys = new Set<string>();
  for (const s of history) {
    if (s.type === 'strength' && s.finishedAt) for (const it of s.items) if (it.sets.length && EXERCISE_BY_ID[it.key]) keys.add(it.key);
  }
  return [...keys]
    .map((key) => {
      const entries = exerciseEntries(history, key, unit);
      const weighted = EXERCISE_BY_ID[key].tracking === 'weighted';
      const series = entries.map((e) => (weighted ? e.workingWeight : e.bestReps));
      return {
        key,
        name: EXERCISE_BY_ID[key].name,
        lastDate: entries[entries.length - 1].date,
        latest: series[series.length - 1],
        change: series[series.length - 1] - series[0],
        series,
        weighted,
      };
    })
    .sort((a, b) => b.lastDate.localeCompare(a.lastDate));
}

export function heightPoints(heights: JumpHeight[]): Point[] {
  return [...heights].sort((a, b) => a.date.localeCompare(b.date)).map((h) => ({ date: h.date, value: h.inches }));
}

/** Finished workouts of one type, oldest first. */
export function sessionsOf(history: Session[], type: Session['type']): Session[] {
  return history.filter((s) => s.type === type && s.finishedAt).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}

/** Average 17s sprint time per basketball session. */
export function sprintPoints(history: Session[]): Point[] {
  return sessionsOf(history, 'hoops').flatMap((s) => {
    const sprint = s.items.find((i) => i.key === 'sprints/seventeens');
    if (!sprint || !sprint.sets.length) return [];
    const avg = sprint.sets.reduce((n, x) => n + x.reps, 0) / sprint.sets.length;
    return [{ date: s.startedAt, value: Math.round(avg * 10) / 10 }];
  });
}

export function durationPoints(sessions: Session[]): Point[] {
  return sessions.filter((s) => s.durationSec).map((s) => ({ date: s.startedAt, value: Math.round((s.durationSec ?? 0) / 60) }));
}

export function inRange(points: Point[], range: '1M' | '3M' | 'All', now = Date.now()): Point[] {
  if (range === 'All') return points;
  const days = range === '1M' ? 31 : 92;
  const cutoff = now - days * 86400_000;
  return points.filter((p) => Date.parse(p.date) >= cutoff);
}
