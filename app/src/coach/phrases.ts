/**
 * What the audio coach says. Plain, neutral wording: names, sets, weights, targets and timing only.
 */
import { JUMP_EXERCISES } from '../data/plyometrics';
import { HOOPS_SECTIONS } from '../data/basketball';
import { caliExerciseForKey, groupLabel } from '../data/calisthenics';
import type { Session } from '../engine/types';
import { GOALS, type Unit } from '../engine/weightEngine';

export const spokenUnit = (u: Unit) => (u === 'lb' ? 'pounds' : 'kilos');

export function spokenDuration(sec: number): string {
  const s = Math.round(sec);
  if (s < 60) return `${s} seconds`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  const mins = m === 1 ? '1 minute' : `${m} minutes`;
  return r ? `${mins} ${r} seconds` : mins;
}

/** Spoken when an item comes up (or a new set of it). `weight` is the suggested weight, if any. */
export function introPhrase(session: Session, idx: number, weight: number | null): string {
  const it = session.items[idx];
  if (!it) return '';
  const unit = session.unit ?? 'lb';
  const setNo = it.sets.length + 1;
  const setText = it.targetSets > 1 ? (setNo === it.targetSets ? 'Last set.' : `Set ${setNo} of ${it.targetSets}.`) : '';

  if (session.type === 'hoops') {
    const sectionItems = session.items.filter((x) => x.group === it.group);
    const first = sectionItems[0] === it && it.sets.length === 0;
    const n = HOOPS_SECTIONS.findIndex((s) => s.name === it.group) + 1;
    const head = first ? `Section ${n}, ${groupLabel(it.group)}. ` : '';
    if (it.tracking === 'seconds') return `${head}${it.name}. ${setText} Tap start when ready.`.replace(/\s+/g, ' ').trim();
    if (it.tracking === 'count') return `${head}${it.name}. Count your makes.`;
    return `${head}${it.name}.`;
  }

  // Running Drills: the name and the distance sentence of the cue; the rest is on screen.
  if (it.tracking === 'check' && session.type === 'calisthenics' && /^mmd[12]:/.test(it.key) && it.detail) return `${it.name}. ${it.detail.split(/(?<=\.)\s/)[0]}`;
  if (it.tracking === 'check') return it.detail ? `${it.name}. ${it.detail.replace(/\.$/, "")}.` : `${it.name}.`;

  if (session.type === 'calisthenics') {
    const ex = caliExerciseForKey(it.key);
    return ex ? `${it.name}. ${ex.cadence}.` : `${it.name}.`;
  }
  if (session.type === 'jump') {
    const each = JUMP_EXERCISES.find((j) => j.key === it.key)?.eachLeg ? ' each leg' : '';
    return `${it.name}. ${setText} ${it.targetReps} reps${each}.`.replace(/\s+/g, ' ').trim();
  }

  const range = GOALS[session.goal ?? 'strength'].range;
  if (it.tracking === 'timed') return `${it.name}. ${setText} Tap start when ready.`.replace(/\s+/g, ' ').trim();
  const target = `Aim for ${range.min} to ${range.max} reps.`;
  if (it.tracking === 'weighted') {
    const w = weight ? `${weight} ${spokenUnit(unit)}.` : 'Baseline set. Enter a starting weight.';
    return `${it.name}. ${setText} ${w} ${target}`.replace(/\s+/g, ' ').trim();
  }
  return `${it.name}. ${setText} ${target}`.replace(/\s+/g, ' ').trim();
}

export function startPhrase(session: Session, resumed: boolean): string {
  if (resumed) return `Resuming ${session.title}.`;
  if (session.type === 'run') return 'Run started.';
  const count = session.items.filter((i) => i.tracking !== 'check' || session.type === 'hoops').length;
  const what = session.type === 'hoops' ? 'drills' : 'exercises';
  return `Starting ${session.title}. ${count} ${what}.`;
}

export function restPhrase(sec: number, programLimit: boolean): string {
  return programLimit ? `Rest. Up to ${spokenDuration(sec)}.` : `Rest. ${spokenDuration(sec)}.`;
}

/** Start of the 2-minute setup pause before a strength exercise: what to load. */
export function setupPhrase(name: string, weight: number | null, unit: Unit, warmup: boolean): string {
  if (warmup) {
    return weight
      ? `Get set up. ${name}. Load ${weight} ${spokenUnit(unit)} for your warm-up set.`
      : `Get set up. ${name}. Pick a light weight for your warm-up set.`;
  }
  return weight ? `Get set up. ${name}. Load ${weight} ${spokenUnit(unit)}.` : `Get set up. ${name}.`;
}

export function warmupPhrase(name: string, weight: number | null, unit: Unit): string {
  const w = weight ? `${weight} ${spokenUnit(unit)} for 10 easy reps.` : 'A light weight for 10 easy reps.';
  return `${name}. Warm-up set. ${w} It doesn't count.`;
}

export const levelUpPhrase = (name: string, weight: number, unit: Unit) => `Level up! ${name}, ${weight} ${spokenUnit(unit)}.`;

export const goPhrase = (intro: string) => `Go. ${intro}`;
export const noRestPhrase = (intro: string) => `No rest. Next: ${intro}`;
export const skipPhrase = (intro: string) => (intro ? `Skipped for now. Next: ${intro}` : 'Skipped for now.');
export const allDonePhrase = 'All sets done. Tap finish to save.';

export function finishPhrase(count: number, goal: number): string {
  return count >= goal
    ? `Workout saved. That's ${count} of ${goal} this week. Weekly goal met.`
    : `Workout saved. That's ${count} of ${goal} this week.`;
}
/** Stretch start: the name (and the side or position) first, then "Get ready". */
export const stretchReadyPhrase = (name: string, position: string) => `${name}, ${position}. Get ready.`;
/** Yoga pose call-out: name first, then the side, then the cue. There is no "Get ready" in front of it. */
export function yogaPosePhrase(name: string, side: string | null, cue?: string): string {
  return `${name}.${side ? ` ${side} side.` : ''}${cue ? ` ${cue}.` : ''}`;
}
export const stretchGatePhrase = 'Ready for the stretches? Tap start when you are ready.';
