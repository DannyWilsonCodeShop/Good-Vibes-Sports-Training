/**
 * Weekly plan rules (Requirement 3). Pure and deterministic: the output depends only on the arguments.
 *
 * Conventions:
 * - `n` in `opts` is the program week number. The number of workouts in a week is `items.filter(kind==='workout').length`.
 * - Fixed items (tests, check-ins, pre-placed workouts) are placed first. Fixed tests and fixed workouts occupy their
 *   day; check-ins do not. Fixed workouts count toward the weekly target; tests do not.
 * - An "easy" Calisthenics session is a Calisthenics item with variant 'short' and intensity 'easy'. It is used for the
 *   easy item of a week of 5 or more workouts when Yoga is not allowed.
 * - C4 (easy item when 5+ workouts) is relaxable and is therefore not reported by `violations`.
 */
import type { Session } from '../types';
import type { CoachProfile, Phase, PlanType, PlannedWorkout, ProgramWeek, Weekday } from './types';

const ALL_TYPES: PlanType[] = ['strength', 'jump', 'calisthenics', 'yoga', 'hoops', 'run'];

/** Plays basketball and is in season (Requirement 20.9). */
export function inSeason(profile: CoachProfile): boolean {
  return !!profile.sport?.basketball && !!profile.sport?.inSeason;
}

/** Types the planner may schedule for this profile. */
export function allowedTypes(profile: CoachProfile): PlanType[] {
  const out = new Set<PlanType>(ALL_TYPES);
  for (const t of profile.avoid) out.delete(t);
  const skip = profile.skip;
  if (skip.includes('jumping')) out.delete('jump');
  if (skip.includes('floor')) out.delete('yoga');
  if (skip.includes('running')) out.delete('run');
  if (skip.includes('lifting')) out.delete('strength');
  const eq = profile.equipment;
  if (!eq.gym && !eq.dumbbells) out.delete('strength');
  // Basketball needs a court and an interest: plays or wants to learn basketball, or the sport goal.
  const hoopsInterest = !!profile.sport?.basketball || !!profile.sport?.learn || profile.goals.includes('sport');
  if (!eq.court || !hoopsInterest) out.delete('hoops');
  if (inSeason(profile)) out.delete('jump');
  if (!eq.route) out.delete('run');
  if (!eq.mat) out.delete('yoga');
  // Strength is replaced by Calisthenics when there is no gym and no dumbbells (unless Calisthenics is avoided).
  return ALL_TYPES.filter((t) => out.has(t));
}

type Variant = PlannedWorkout['variant'];
type Intensity = PlannedWorkout['intensity'];

export function intensityOf(type: PlanType, variant?: Variant): Intensity {
  switch (type) {
    case 'strength':
    case 'jump':
    case 'hoops':
      return 'hard';
    case 'run':
      return variant === 'speed' ? 'hard' : 'moderate';
    case 'calisthenics':
      return variant === 'short' ? 'easy' : 'moderate';
    case 'yoga':
      return variant === 'short' ? 'easy' : 'moderate';
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Constraint checks
// ---------------------------------------------------------------------------------------------------------------------

const R_ONE_PER_DAY = 'One workout per day';
const R_STRENGTH = 'No Strength on consecutive days';
const R_JUMP = 'No Plyometrics on consecutive days';
const R_JUMP_HOOPS = 'No Plyometrics next to Basketball';
const R_HARD3 = 'No more than two hard workouts in a row';
const R_TEST = 'No hard workout on a test day or the day before';

/** Every broken rule for the week (empty when the week is fine). */
export function violations(week: ProgramWeek): string[] {
  const out: string[] = [];
  const add = (r: string) => {
    if (!out.includes(r)) out.push(r);
  };
  const byDay = new Map<number, PlannedWorkout[]>();
  for (const it of week.items) {
    if (it.kind === 'checkin') continue;
    const l = byDay.get(it.day) ?? [];
    l.push(it);
    byDay.set(it.day, l);
  }
  const typeAt = (d: number): PlanType | undefined => {
    const l = byDay.get(d);
    const w = l?.find((x) => x.kind === 'workout');
    return w?.type;
  };
  const hardAt = (d: number): boolean => !!byDay.get(d)?.some((x) => x.kind === 'workout' && x.intensity === 'hard');
  const testDays = new Set<number>(week.items.filter((i) => i.kind === 'test').map((i) => i.day));
  for (const [, l] of byDay) if (l.length > 1) add(R_ONE_PER_DAY);
  for (let d = 0; d < 7; d++) {
    const t = typeAt(d);
    const nx = typeAt(d + 1);
    if (t === 'strength' && nx === 'strength') add(R_STRENGTH);
    if (t === 'jump' && nx === 'jump') add(R_JUMP);
    if ((t === 'jump' && nx === 'hoops') || (t === 'hoops' && nx === 'jump')) add(R_JUMP_HOOPS);
    if (hardAt(d) && hardAt(d + 1) && hardAt(d + 2)) add(R_HARD3);
    if (hardAt(d) && (testDays.has(d) || testDays.has(d + 1))) add(R_TEST);
  }
  return out;
}

/** Can the item move to `toDay`? Needs an available, free day and a week without violations afterward. */
export function canMove(
  week: ProgramWeek,
  itemId: string,
  toDay: Weekday,
  profile: CoachProfile,
): { ok: true } | { ok: false; rule: string } {
  const item = week.items.find((i) => i.id === itemId);
  if (!item) return { ok: false, rule: 'Workout not found' };
  if (item.kind === 'test') return { ok: false, rule: 'Physical Fitness Tests cannot be moved' };
  if (item.done) return { ok: false, rule: 'Finished workouts cannot be moved' };
  if (item.day === toDay) return { ok: false, rule: 'Already on that day' };
  if (!profile.days.includes(toDay)) return { ok: false, rule: 'Not an available day' };
  if (week.items.some((i) => i.id !== itemId && i.kind !== 'checkin' && i.day === toDay)) {
    return { ok: false, rule: R_ONE_PER_DAY };
  }
  const moved: ProgramWeek = {
    ...week,
    items: week.items.map((i) => (i.id === itemId ? { ...i, day: toDay, moved: true } : i)),
  };
  const v = violations(moved);
  return v.length ? { ok: false, rule: v[0] } : { ok: true };
}

// ---------------------------------------------------------------------------------------------------------------------
// Mix
// ---------------------------------------------------------------------------------------------------------------------

type Slot = PlanType[];
const S: Slot = ['strength'];
const R: Slot = ['run'];
const Y: Slot = ['yoga'];
const FALLBACK: Record<string, PlanType[]> = {
  strength: ['strength', 'calisthenics', 'run', 'yoga'],
  run: ['run', 'hoops', 'calisthenics', 'yoga', 'jump'],
  yoga: ['yoga', 'calisthenics', 'run'],
  calisthenics: ['calisthenics', 'yoga', 'run'],
  jump: ['jump', 'calisthenics', 'run'],
  hoops: ['hoops', 'run', 'calisthenics'],
};

function baselineSlots(n: number): Slot[] {
  switch (n) {
    case 1:
      return [['strength', 'run']];
    case 2:
      return [S, ['run', 'calisthenics']];
    case 3:
      return [S, R, Y];
    case 4:
      return [S, R, S, ['calisthenics', 'yoga']];
    case 5:
      return [S, R, ['calisthenics', 'jump'], S, Y];
    case 6:
      return [S, R, ['calisthenics', 'jump'], S, Y, ['hoops', 'run']];
    default:
      return [S, R, ['calisthenics', 'jump'], S, Y, ['hoops', 'run'], Y];
  }
}

const GOAL_WEIGHTS: Record<string, Partial<Record<PlanType, number>>> = {
  strength: { strength: 2 },
  muscle: { strength: 2 },
  run: { run: 2 },
  sport: { jump: 2, hoops: 2 },
  mobility: { yoga: 2, calisthenics: 2 },
  general: {},
  habit: { yoga: 1, calisthenics: 1 },
};
const HARD_TYPES: PlanType[] = ['strength', 'jump', 'hoops'];
const SM = new Set<PlanType>(['strength', 'calisthenics']);
const EM = new Set<PlanType>(['run', 'calisthenics', 'hoops', 'yoga']);

function weightsFor(profile: CoachProfile, phase: Phase, taper: boolean): Record<PlanType, number> {
  const w: Record<PlanType, number> = { strength: 0, jump: 0, calisthenics: 0, yoga: 0, hoops: 0, run: 0 };
  const mult = phase === 'peak' ? 2 : 1;
  for (const g of profile.goals) {
    const gw = GOAL_WEIGHTS[g] ?? {};
    for (const t of ALL_TYPES) w[t] += (gw[t] ?? 0) * mult;
  }
  if (phase === 'foundation' || phase === 'taper' || taper) for (const t of HARD_TYPES) w[t] -= 1;
  return w;
}

function deficit(mix: PlanType[], allowed: Set<PlanType>): number {
  const n = mix.length;
  let d = 0;
  if (n >= 4) {
    const sm = mix.filter((t) => SM.has(t)).length;
    const em = mix.filter((t) => EM.has(t)).length;
    // Only demand what the allowed types can provide.
    const smCan = [...SM].some((t) => allowed.has(t));
    const emCan = [...EM].some((t) => allowed.has(t));
    if (smCan) d += Math.max(0, 2 - sm) * 10;
    if (emCan) d += Math.max(0, 2 - em) * 10;
  }
  if (n >= 5 && (allowed.has('yoga') || allowed.has('calisthenics')) && !mix.some((t) => t === 'yoga' || t === 'calisthenics')) {
    d += 1;
  }
  return d;
}

function buildMix(profile: CoachProfile, count: number, phase: Phase, taper: boolean, allowedList: PlanType[]): PlanType[] {
  const allowed = new Set(allowedList);
  if (count <= 0 || allowed.size === 0) return [];
  const w = weightsFor(profile, phase, taper);
  const mix: PlanType[] = [];
  const countOf = (t: PlanType) => mix.filter((x) => x === t).length;

  for (const slot of baselineSlots(count)) {
    // Pick the best-weighted allowed alternative; ties keep the baseline order.
    let best: PlanType | undefined;
    for (const t of slot) {
      if (!allowed.has(t)) continue;
      if (best === undefined || w[t] > w[best]) best = t;
    }
    if (best === undefined) {
      // Primary type is not allowed: take the allowed fallback used least so far.
      const chain = (FALLBACK[slot[0]] ?? []).filter((t) => allowed.has(t));
      for (const t of chain) if (best === undefined || countOf(t) < countOf(best)) best = t;
    }
    if (best === undefined) best = allowedList[0];
    mix.push(best);
  }

  // Goal boosts: bring each goal type in, and (build/peak, 4+ workouts) a second copy of the core types.
  const boosted = new Set<number>();
  let budget = Math.floor(count / 2);
  const boostTypes: PlanType[] = [];
  const goalOrder = [...profile.goals];
  for (const g of goalOrder) {
    const gw = GOAL_WEIGHTS[g] ?? {};
    for (const t of ALL_TYPES) if ((gw[t] ?? 0) > 0 && !boostTypes.includes(t)) boostTypes.push(t);
  }
  boostTypes.sort((a, b) => w[b] - w[a]);
  const wantsSecond = (t: PlanType) =>
    count >= 4 && phase !== 'foundation' && phase !== 'taper' && !taper && ['strength', 'run', 'calisthenics', 'yoga'].includes(t);
  for (const t of boostTypes) {
    if (!allowed.has(t) || budget <= 0) continue;
    const have = countOf(t);
    if (have >= 1 && !(wantsSecond(t) && have < 2 && profile.goals[0] !== 'habit')) continue;
    // Victim: lowest weight, latest index, not already boosted, not the same type.
    const order = mix
      .map((ty, i) => ({ ty, i }))
      .filter((x) => !boosted.has(x.i) && x.ty !== t && !boostTypes.includes(x.ty))
      .sort((a, b) => w[a.ty] - w[b.ty] || b.i - a.i);
    const before = deficit(mix, allowed);
    for (const v of order) {
      const trial = mix.slice();
      trial[v.i] = t;
      if (deficit(trial, allowed) <= before && w[t] > w[v.ty]) {
        mix[v.i] = t;
        boosted.add(v.i);
        budget--;
        break;
      }
    }
  }

  // Foundation / taper: fewer hard types.
  if ((phase === 'foundation' || phase === 'taper' || taper) && count >= 3) {
    const cap = Math.floor(count / 2);
    const soft = (['calisthenics', 'yoga', 'run'] as PlanType[]).filter((t) => allowed.has(t));
    for (let guard = 0; guard < count; guard++) {
      const hardIdx = mix.map((t, i) => (HARD_TYPES.includes(t) ? i : -1)).filter((i) => i >= 0);
      if (hardIdx.length <= cap || soft.length === 0) break;
      const i = hardIdx[hardIdx.length - 1];
      const repl = soft.slice().sort((a, b) => mix.filter((x) => x === a).length - mix.filter((x) => x === b).length)[0];
      const trial = mix.slice();
      trial[i] = repl;
      if (deficit(trial, allowed) > deficit(mix, allowed)) break;
      mix[i] = repl;
    }
  }

  fixMinimums(mix, allowed);
  if (inSeason(profile)) {
    // In season: at most one Basketball workout a week. Extra ones become the least used fallback type.
    const chain = FALLBACK.hoops.filter((t) => t !== 'hoops' && allowed.has(t));
    for (let i = mix.length - 1; i >= 0; i--) {
      if (mix[i] !== 'hoops' || mix.filter((t) => t === 'hoops').length <= 1) continue;
      let best: PlanType | undefined;
      for (const t of chain) if (best === undefined || countOf(t) < countOf(best)) best = t;
      if (best) mix[i] = best;
      else mix.splice(i, 1);
    }
  }
  return mix;
}

function fixMinimums(mix: PlanType[], allowed: Set<PlanType>): void {
  for (let guard = 0; guard < mix.length * 2; guard++) {
    const before = deficit(mix, allowed);
    if (before === 0) return;
    const n = mix.length;
    const sm = mix.filter((t) => SM.has(t)).length;
    const em = mix.filter((t) => EM.has(t)).length;
    const needSM = n >= 4 && sm < 2;
    const needEM = n >= 4 && em < 2;
    let order: PlanType[];
    if (needSM && needEM) order = ['calisthenics', 'strength', 'run', 'yoga', 'hoops'];
    else if (needSM) order = ['calisthenics', 'strength'];
    else if (needEM) order = ['run', 'yoga', 'hoops', 'calisthenics'];
    else order = ['yoga', 'calisthenics'];
    let done = false;
    for (const repl of order) {
      if (!allowed.has(repl)) continue;
      for (let i = n - 1; i >= 0; i--) {
        if (mix[i] === repl) continue;
        const trial = mix.slice();
        trial[i] = repl;
        if (deficit(trial, allowed) < before) {
          mix[i] = repl;
          done = true;
          break;
        }
      }
      if (done) break;
    }
    if (!done) return;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------------------------------------------------

interface Draft {
  type: PlanType;
  variant?: Variant;
  minutes: number;
  intensity: Intensity;
}

function runMinutes(m: number): number {
  return m <= 30 ? 30 : m <= 45 ? 45 : 60;
}

/** First week of the phase (1-based) with speed runs, or null for none. Old profiles without a Running level keep canRun20. */
export function speedRunsFrom(profile: CoachProfile): { phase: 'build' | 'peak'; week: number } | null {
  const lvl = profile.level?.running;
  if (lvl === undefined) return profile.canRun20 ? { phase: 'build', week: 1 } : null;
  if (lvl === 'new') return { phase: 'peak', week: 1 };
  if (!profile.canRun20) return null;
  return { phase: 'build', week: lvl === 'experienced' ? 1 : 3 };
}

function speedRunsOn(profile: CoachProfile, phase: Phase, phaseWeek: number): boolean {
  const from = speedRunsFrom(profile);
  if (!from) return false;
  if (phase === 'peak') return true;
  return phase === 'build' && from.phase === 'build' && phaseWeek >= from.week;
}

function finalize(types: PlanType[], profile: CoachProfile, phase: Phase, phaseWeek: number): Draft[] {
  const n = types.length;
  const mins = profile.goals.includes('habit') ? Math.min(profile.minutes, 30) : profile.minutes;
  const yogaCount = types.filter((t) => t === 'yoga').length;
  const foundation = phase === 'foundation';
  const shortRun = foundation && (profile.level?.running === 'new' || profile.level?.running === 'some');
  const shortYoga = foundation && (profile.level?.yoga === 'new' || profile.level?.yoga === 'some');
  const learn = !!profile.sport?.learn;
  let yogaSeen = 0;
  let hoopsSeen = 0;
  let runSeen = 0;
  const lastCal = types.lastIndexOf('calisthenics');
  const needEasyCal = n >= 5 && yogaCount === 0;
  return types.map((type, i): Draft => {
    let variant: Variant;
    let minutes: number;
    switch (type) {
      case 'strength':
        minutes = mins;
        break;
      case 'jump':
        minutes = Math.min(mins, 45);
        break;
      case 'hoops':
        variant = learn || hoopsSeen++ % 2 === 0 ? 'drills' : 'open';
        minutes = Math.min(mins, 60);
        break;
      case 'run':
        if (runSeen++ === 0 && speedRunsOn(profile, phase, phaseWeek)) variant = 'speed';
        minutes = shortRun ? Math.min(20, runMinutes(mins)) : runMinutes(mins);
        break;
      case 'yoga': {
        const first = yogaSeen++ === 0;
        // A full flow only when it is not the week's only easy item.
        variant = !shortYoga && first && mins === 90 && (yogaCount > 1 || n < 5) ? 'full' : 'short';
        minutes = variant === 'full' ? 30 : 15;
        break;
      }
      case 'calisthenics':
        minutes = Math.min(mins, 45);
        if (needEasyCal && i === lastCal) {
          variant = 'short';
          minutes = Math.min(mins, 30);
        }
        break;
    }
    return { type, variant, minutes, intensity: intensityOf(type, variant) };
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Placement
// ---------------------------------------------------------------------------------------------------------------------

interface Cell {
  type?: PlanType;
  hard: boolean;
}

function combos(days: number[], k: number): number[][] {
  const out: number[][] = [];
  const cur: number[] = [];
  const rec = (start: number) => {
    if (cur.length === k) {
      out.push(cur.slice());
      return;
    }
    for (let i = start; i < days.length; i++) {
      cur.push(days[i]);
      rec(i + 1);
      cur.pop();
    }
  };
  rec(0);
  return out;
}

function orderedSubsets(free: number[], k: number, backToBack: boolean): number[][] {
  const list = combos(free, k).map((c) => {
    let adj = 0;
    for (let i = 1; i < c.length; i++) if (c[i] - c[i - 1] === 1) adj++;
    let spread = 0;
    for (let i = 0; i < c.length; i++) {
      const ideal = Math.round(((i + 0.5) * free.length) / k - 0.5);
      spread += Math.abs(free.indexOf(c[i]) - ideal);
    }
    return { c, adj, spread };
  });
  list.sort((a, b) => {
    if (!backToBack && a.adj !== b.adj) return a.adj - b.adj;
    if (a.spread !== b.spread) return a.spread - b.spread;
    for (let i = 0; i < a.c.length; i++) if (a.c[i] !== b.c[i]) return a.c[i] - b.c[i];
    return 0;
  });
  return list.map((x) => x.c);
}

function hasAdjacent(c: number[]): boolean {
  for (let i = 1; i < c.length; i++) if (c[i] - c[i - 1] === 1) return true;
  return false;
}

function placeOn(
  days: number[],
  drafts: Draft[],
  fixed: Map<number, Cell>,
  testDays: Set<number>,
): Map<number, Draft> | null {
  const placed = new Map<number, Draft>();
  const used = new Array<boolean>(drafts.length).fill(false);
  const cellAt = (d: number): Cell | undefined => {
    const p = placed.get(d);
    if (p) return { type: p.type, hard: p.intensity === 'hard' };
    return fixed.get(d);
  };
  const ok = (d: number, it: Draft): boolean => {
    const hard = it.intensity === 'hard';
    if (hard && (testDays.has(d) || testDays.has(d + 1))) return false;
    for (const nd of [d - 1, d + 1]) {
      const c = cellAt(nd);
      if (!c) continue;
      if (it.type === 'strength' && c.type === 'strength') return false;
      if (it.type === 'jump' && (c.type === 'jump' || c.type === 'hoops')) return false;
      if (it.type === 'hoops' && c.type === 'jump') return false;
    }
    if (hard) {
      const h = (x: number) => !!cellAt(x)?.hard;
      if ((h(d - 2) && h(d - 1)) || (h(d - 1) && h(d + 1)) || (h(d + 1) && h(d + 2))) return false;
    }
    return true;
  };
  const rec = (idx: number): boolean => {
    if (idx === days.length) return true;
    const d = days[idx];
    const tried = new Set<string>();
    for (let i = 0; i < drafts.length; i++) {
      if (used[i]) continue;
      const key = `${drafts[i].type}/${drafts[i].variant ?? ''}`;
      if (tried.has(key)) continue;
      tried.add(key);
      if (!ok(d, drafts[i])) continue;
      used[i] = true;
      placed.set(d, drafts[i]);
      if (rec(idx + 1)) return true;
      placed.delete(d);
      used[i] = false;
    }
    return false;
  };
  return rec(0) ? placed : null;
}

// ---------------------------------------------------------------------------------------------------------------------
// planWeek
// ---------------------------------------------------------------------------------------------------------------------

export interface PlanWeekOpts {
  phase?: Phase;
  taper?: boolean;
  programId?: string;
  n?: number;
  /** Tests, check-ins and pre-placed workouts to place first. */
  fixed?: PlannedWorkout[];
  firstDay?: Weekday;
  lastDay?: Weekday;
  /** 1-based week within the phase (default 1). Decides when speed runs start. */
  phaseWeek?: number;
}

export function planWeek(
  profile: CoachProfile,
  _history: Session[],
  weekStart: string,
  opts: PlanWeekOpts = {},
): ProgramWeek {
  const taper = !!opts.taper;
  const phase: Phase = opts.phase ?? (taper ? 'taper' : 'build');
  const first = opts.firstDay ?? 0;
  const last = opts.lastDay ?? 6;
  const notes: string[] = [];
  const fixedItems = (opts.fixed ?? []).slice().sort((a, b) => a.day - b.day);
  const fixedWorkouts = fixedItems.filter((f) => f.kind === 'workout');
  const occupied = new Set(fixedItems.filter((f) => f.kind !== 'checkin').map((f) => f.day as number));
  const testDays = new Set(fixedItems.filter((f) => f.kind === 'test').map((f) => f.day as number));

  const available = [...new Set(profile.days)].filter((d) => d >= first && d <= last).sort((a, b) => a - b);
  const free = available.filter((d) => !occupied.has(d));
  const target = taper ? Math.ceil(profile.perWeek / 2) : profile.perWeek;
  const wanted = Math.max(0, target - fixedWorkouts.length);
  let count = Math.min(wanted, free.length);
  if (count < wanted) {
    notes.push(
      `Scheduled ${count + fixedWorkouts.length} of ${target} workouts: only ${available.length} available day${available.length === 1 ? '' : 's'} this week.`,
    );
  }
  if (taper) notes.push(`Lighter week: ${target} workouts instead of ${profile.perWeek}.`);

  const allowedList = allowedTypes(profile);
  const fixedCells = new Map<number, Cell>();
  for (const f of fixedItems) {
    if (f.kind === 'checkin') continue;
    fixedCells.set(f.day, { type: f.type, hard: f.kind === 'workout' && f.intensity === 'hard' });
  }

  let types = count > 0 ? buildMix(profile, count, phase, taper, allowedList) : [];
  if (types.length > 0 && types.length < count) {
    notes.push('In season, Basketball is limited to one workout a week, so one workout was dropped.');
  }
  if (count > 0 && types.length === 0) {
    notes.push('No workout types are available with your answers.');
    count = 0;
  }
  let placement: Map<number, Draft> | null = new Map();
  let drafts: Draft[] = [];

  while (types.length > 0) {
    drafts = finalize(types, profile, phase, opts.phaseWeek ?? 1);
    placement = null;
    const hasEasy = types.length < 5 || drafts.some((d) => d.intensity === 'easy');
    // Relax in order: back-to-back preference, then the easy-day minimum. Never the spacing rules.
    const levels: Array<{ noAdj: boolean; needEasy: boolean }> = [];
    if (!profile.backToBack) levels.push({ noAdj: true, needEasy: true });
    levels.push({ noAdj: false, needEasy: true }, { noAdj: false, needEasy: false });
    for (const lv of levels) {
      if (lv.needEasy && !hasEasy) continue;
      for (const c of orderedSubsets(free, types.length, profile.backToBack)) {
        if (lv.noAdj && hasAdjacent(c)) continue;
        placement = placeOn(c, drafts, fixedCells, testDays);
        if (placement) break;
      }
      if (placement) break;
    }
    if (placement) break;
    // Make one hard item gentler (never a rule change), then drop the last item if nothing else works.
    const swapIdx = types.map((t, i) => (HARD_TYPES.includes(t) ? i : -1)).filter((i) => i >= 0);
    const soft = (['calisthenics', 'yoga'] as PlanType[]).find((t) => allowedList.includes(t));
    if (swapIdx.length > 0 && soft) {
      types = types.slice();
      types[swapIdx[swapIdx.length - 1]] = soft;
      continue;
    }
    types = types.slice(0, -1);
    notes.push('Could not fit every workout without breaking a spacing rule, so one was dropped.');
  }

  const items: PlannedWorkout[] = fixedItems.map((f) => ({ ...f }));
  if (placement) {
    for (const [day, d] of placement) {
      const item: PlannedWorkout = {
        id: `${weekStart}-${day}-${d.type}`,
        day: day as Weekday,
        kind: 'workout',
        type: d.type,
        intensity: d.intensity,
        minutes: d.minutes,
      };
      if (d.variant) item.variant = d.variant;
      items.push(item);
    }
  }
  items.sort((a, b) => a.day - b.day);

  return {
    programId: opts.programId ?? 'adhoc',
    n: opts.n ?? 1,
    weekStart,
    phase,
    focus: `${phase} week`,
    items,
    notes,
  };
}
