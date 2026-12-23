/**
 * Personal greeting and consistency encouragement. Neutral wording about showing up and the weekly
 * goal only: no health claims, no promised results.
 */
import type { WeekStat } from '../engine/weekly';

export function timeOfDay(hour: number): 'morning' | 'afternoon' | 'evening' {
  return hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
}

export function greeting(firstName: string | undefined, now: Date): string {
  const hi = `Good ${timeOfDay(now.getHours())}`;
  return firstName ? `${hi}, ${firstName}` : hi;
}

/** One line under the greeting, from this week's count, the goal and the streak of goal weeks. */
export function encouragement(week: WeekStat, streak: number): string {
  const left = week.goal - week.count;
  if (week.count === 0) return streak > 0 ? `${streak}-week streak. Start this week strong.` : 'New week. Every workout counts.';
  if (left <= 0) return streak > 1 ? `Weekly goal met. ${streak} weeks in a row.` : 'Weekly goal met. Keep it rolling.';
  if (left === 1) return `${week.count} down, 1 to go this week.`;
  return `${week.count} of ${week.goal} this week. Keep showing up.`;
}

/** Spoken at the start of a workout. */
export function startGreeting(firstName: string | undefined): string {
  return firstName ? `Let's go, ${firstName}.` : "Let's go.";
}

/** Spoken after saving a workout. */
export function finishGreeting(firstName: string | undefined, count: number, goal: number): string {
  const who = firstName ? `Nice work, ${firstName}.` : 'Nice work.';
  if (count >= goal) return `${who} ${count} of ${goal} this week. Weekly goal met.`;
  const left = goal - count;
  return `${who} ${count} of ${goal} this week. ${left === 1 ? 'One more' : `${left} more`} to hit your goal.`;
}
