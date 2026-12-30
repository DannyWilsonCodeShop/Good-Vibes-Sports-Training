/** Calisthenics session builder and Conditioning Drill rotation. */
import { CALI_DRILLS, caliExerciseForKey, groupLabel, type DrillId } from '../data/calisthenics';
import { FULL_BODY_STRETCH } from '../data/exercises';
import type { Session, SessionItem } from './types';

export { caliExerciseForKey };

type ConditioningId = 'cd1' | 'cd2' | 'cd3';
const CONDITIONING: ConditioningId[] = ['cd1', 'cd2', 'cd3'];
const SHORT_NAME: Record<DrillId, string> = {
  prep: 'Preparation',
  hsd: 'Hip Stability',
  mmd1: 'Movement Drill 1',
  mmd2: 'Movement Drill 2',
  cd1: 'Conditioning 1',
  cd2: 'Conditioning 2',
  cd3: 'Conditioning 3',
  recovery: 'Recovery',
};

/** The Conditioning Drills a calisthenics session used, from its item keys. */
function conditioningUsed(s: Session): ConditioningId[] {
  return CONDITIONING.filter((id) => s.items.some((it) => it.key.startsWith(`${id}:`)));
}

/**
 * The Conditioning Drill after the one used in the latest finished Calisthenics workout that included one
 * (cd1, then cd2, then cd3, then cd1 again). cd1 when there is none.
 */
export function nextConditioning(sessions: Session[]): ConditioningId {
  const done = sessions
    .filter((s) => s.type === 'calisthenics' && s.finishedAt)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  for (const s of done) {
    const used = conditioningUsed(s);
    if (used.length) return CONDITIONING[(CONDITIONING.indexOf(used[used.length - 1]) + 1) % CONDITIONING.length];
  }
  return 'cd1';
}

/** Drills selected when the Calisthenics screen opens: Preparation, the next Conditioning Drill, Recovery. */
export function defaultDrills(sessions: Session[]): DrillId[] {
  return ['prep', nextConditioning(sessions), 'recovery'];
}

/** Chosen drills in canonical order (Preparation, Hip Stability, Movement 1 and 2, Conditioning 1 to 3, Recovery), repeats removed. */
export function orderDrills(drills: DrillId[]): DrillId[] {
  const chosen = new Set(drills);
  return CALI_DRILLS.filter((d) => chosen.has(d.id)).map((d) => d.id);
}

const RUNNING: DrillId[] = ['hsd', 'mmd1', 'mmd2'];

function titleFor(ids: DrillId[]): string {
  if (ids.length === 3 && ids.includes('prep') && ids.includes('hsd') && ids.includes('recovery')) return 'Calisthenics · Easy';
  const hasCd = ids.some((id) => id.startsWith('cd'));
  if (ids.length === RUNNING.length && RUNNING.every((id) => ids.includes(id))) return 'Running drills';
  const hasRunning = ids.some((id) => RUNNING.includes(id));
  if (ids.includes('prep') && hasCd && ids.includes('recovery')) return hasRunning ? 'Calisthenics + running drills' : 'Calisthenics';
  return `Calisthenics · ${ids.map((id) => SHORT_NAME[id]).join(' + ')}`;
}

/** Total repetitions logged in a Calisthenics workout (recovery stretches have none). */
export function caliTotalReps(s: Session): number {
  return s.items.filter((it) => it.tracking === 'bodyweight').reduce((n, it) => n + it.sets.reduce((m, x) => m + (x.reps || 0), 0), 0);
}
/** Per drill (in workout order): how many exercises were logged and their repetitions. */
export function caliDrillTotals(s: Session): { group: string; done: number; reps: number }[] {
  const out: { group: string; done: number; reps: number }[] = [];
  for (const it of s.items) {
    if (!it.sets.length) continue;
    const group = groupLabel(it.group);
    let row = out.find((r) => r.group === group);
    if (!row) out.push((row = { group, done: 0, reps: 0 }));
    row.done += 1;
    if (it.tracking === 'bodyweight') row.reps += it.sets.reduce((m, x) => m + (x.reps || 0), 0);
  }
  return out;
}
/** `keepOrder` keeps the drills in the order given (planned workouts put the running drills after the Conditioning Drill). */
export function buildCalisthenicsSession(drills: DrillId[], id: string, now: Date, keepOrder = false): Session {
  const ids = keepOrder ? drills : orderDrills(drills);
  const chosen = keepOrder ? ids.flatMap((x) => CALI_DRILLS.filter((d) => d.id === x)) : CALI_DRILLS.filter((d) => ids.includes(d.id));
  const items: SessionItem[] = chosen.flatMap((drill) =>
    drill.exercises.map((ex): SessionItem => {
      if (drill.id === 'recovery') {
        const stretch = FULL_BODY_STRETCH.find((s) => s.art === ex.art);
        return { key: ex.key, name: ex.name, group: drill.name, detail: stretch?.detail, tracking: 'check', targetSets: 1, sets: [], activeSec: 0 };
      }
      if (drill.id === 'mmd1' || drill.id === 'mmd2') {
        return { key: ex.key, name: ex.name, group: drill.name, detail: ex.cue, tracking: 'check', targetSets: 1, sets: [], activeSec: 0 };
      }
      return { key: ex.key, name: ex.name, group: drill.name, detail: `${ex.cadence} cadence`, tracking: 'bodyweight', targetSets: 1, sets: [], activeSec: 0 };
    }),
  );
  return { id, type: 'calisthenics', title: titleFor(ids), startedAt: now.toISOString(), items };
}
