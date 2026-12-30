// GENERATED COPY of infra/lambda/coach-shared.ts. Do not edit here.
// The App and the AI_Service Lambda share these pure functions. To update: edit the infra file, then run
// cp infra/lambda/coach-shared.ts app/src/engine/coach/shared.ts and re-add this banner.
// shared.test.ts fails if the body differs from the infra file, so the two cannot drift.
// Pure helpers shared by the AI_Service Lambda and the App (no Node or AWS imports).
// Keep the types compatible with app/src/engine/coach/types.ts (CoachProfile).

export type Goal = 'strength' | 'muscle' | 'run' | 'sport' | 'general' | 'mobility' | 'habit';
export type Level = 'new' | 'some' | 'experienced';
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type PlanType = 'strength' | 'jump' | 'calisthenics' | 'yoga' | 'hoops' | 'run';
export type SkipValue = 'jumping' | 'floor' | 'running' | 'lifting';

/** Subset of CoachProfile that free text may fill in. Nested objects may be partial. */
export interface IntakeAnswers {
  goals: Goal[];
  level: Partial<{ lifting: Level; running: Level; yoga: Level }>;
  days: Weekday[];
  backToBack: boolean;
  minutes: 30 | 45 | 60 | 90;
  equipment: Partial<{ gym: boolean; dumbbells: boolean; court: boolean; route: boolean; mat: boolean }>;
  sport: Partial<{ basketball: boolean; inSeason: boolean; learn: boolean }>;
  avoid: PlanType[];
  skip: SkipValue[];
  canRun20: boolean;
  yogaDay: boolean;
  adjust: boolean;
  /** Max 500 characters. */
  note: string;
}

export const ALLOWED = {
  goals: ['strength', 'muscle', 'run', 'sport', 'general', 'mobility', 'habit'],
  levels: ['new', 'some', 'experienced'],
  levelKeys: ['lifting', 'running', 'yoga'],
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  minutes: [30, 45, 60, 90],
  equipmentKeys: ['gym', 'dumbbells', 'court', 'route', 'mat'],
  sportKeys: ['basketball', 'inSeason', 'learn'],
  planTypes: ['strength', 'jump', 'calisthenics', 'yoga', 'hoops', 'run'],
  skip: ['jumping', 'floor', 'running', 'lifting'],
} as const;

export const MAX_GOALS = 2;
export const MAX_NOTE = 500;
export const MAX_WORDS = 80;

export const BANNED: readonly string[] = [
  'health', 'healthy', 'heal', 'cure', 'treat', 'injury', 'pain', 'disease', 'medical', 'doctor', 'diet',
  'calorie', 'lose weight', 'weight loss', 'fat', 'burn', 'body', 'physique', 'guarantee', 'results',
  'will help you', 'prevent',
];

const BANNED_RE = BANNED.map((t) => new RegExp(`(?<![a-z0-9])${t.replace(/\s+/g, '\\s+')}(?![a-z0-9])`, 'i'));

/**
 * Outcome and purpose wording (Req 10.4a). AI text may only describe what is scheduled, never what the training
 * will do. Each entry is a regex source; spaces match any whitespace and `'` matches straight or curly apostrophes.
 */
const OUTCOME_VERBS = 'get|become|feel|see|notice|build|improve|gain|lose|reach|develop|increase|boost';
export const OUTCOME: readonly string[] = [
  'help', 'helps', 'helping', 'helped', 'designed to', 'meant to', 'aims to', 'aim to', 'so you can', 'so that you', 'in order to',
  'build', 'builds', 'building', 'improve', 'improves', 'improving', 'increase', 'increases', 'increasing', 'boost', 'boosts',
  'develop', 'develops', 'developing', 'strengthen', 'strengthens', 'get you', 'make you', 'you will see', "you'll see",
  'notice', 'results', 'gains', 'transform', 'transforms', 'achieve', 'achieves', 'reach your goals?', 'ensure', 'ensures',
  'stronger', 'fitter', 'solid', 'set you up', 'prepare you', 'prepares you', 'on track to', 'foundation for', 'a foundation',
  `(?:will|[a-z]+'ll)\\s+(?:[^\\s]+\\s+){0,3}?(?:${OUTCOME_VERBS})`,
];

const OUTCOME_RE = OUTCOME.map(
  (p) => new RegExp(`(?<![a-z0-9])${p.replace(/'/g, "['’]").replace(/ /g, '\\s+')}(?![a-z0-9])`, 'i'),
);

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function pickList<T extends string | number>(raw: unknown, allowed: readonly T[], max = Infinity): T[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: T[] = [];
  for (const v of raw) {
    const hit = allowed.find((a) => a === v);
    if (hit !== undefined && !out.includes(hit)) out.push(hit);
    if (out.length >= max) break;
  }
  return out;
}

function pickFlags<K extends string>(raw: unknown, keys: readonly K[]): Partial<Record<K, boolean>> | undefined {
  if (!isObj(raw)) return undefined;
  const out: Partial<Record<K, boolean>> = {};
  for (const k of keys) if (typeof raw[k] === 'boolean') out[k] = raw[k] as boolean;
  return Object.keys(out).length ? out : undefined;
}

/** Keeps only allowed values from untrusted input. Never throws; unknown keys are ignored. */
export function validateIntake(raw: unknown): Partial<IntakeAnswers> {
  const out: Partial<IntakeAnswers> = {};
  try {
    if (!isObj(raw)) return out;
    const goals = pickList(raw.goals, ALLOWED.goals, MAX_GOALS);
    if (goals?.length) out.goals = goals;
    if (isObj(raw.level)) {
      const level: IntakeAnswers['level'] = {};
      for (const k of ALLOWED.levelKeys) {
        const v = raw.level[k];
        const hit = ALLOWED.levels.find((l) => l === v);
        if (hit) level[k] = hit;
      }
      if (Object.keys(level).length) out.level = level;
    }
    const days = pickList(raw.days, ALLOWED.weekdays);
    if (days?.length) out.days = days;
    if (typeof raw.backToBack === 'boolean') out.backToBack = raw.backToBack;
    const minutes = ALLOWED.minutes.find((m) => m === raw.minutes);
    if (minutes) out.minutes = minutes;
    const equipment = pickFlags(raw.equipment, ALLOWED.equipmentKeys);
    if (equipment) out.equipment = equipment;
    const sport = pickFlags(raw.sport, ALLOWED.sportKeys);
    if (sport) out.sport = sport;
    const avoid = pickList(raw.avoid, ALLOWED.planTypes);
    if (avoid?.length) out.avoid = avoid;
    const skip = pickList(raw.skip, ALLOWED.skip);
    if (skip?.length) out.skip = skip;
    if (typeof raw.canRun20 === 'boolean') out.canRun20 = raw.canRun20;
    if (typeof raw.yogaDay === 'boolean') out.yogaDay = raw.yogaDay;
    if (typeof raw.adjust === 'boolean') out.adjust = raw.adjust;
    if (typeof raw.note === 'string') {
      const note = raw.note.trim().slice(0, MAX_NOTE).trim();
      if (note) out.note = note;
    }
    return out;
  } catch {
    return {};
  }
}

export function wordCount(text: string): number {
  const t = String(text).trim();
  return t ? t.split(/\s+/).length : 0;
}

/** Every number written in the text (digits, optional decimals). */
export function numbersIn(text: string): number[] {
  return (String(text).match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
}

export function hasBanned(text: string): boolean {
  return BANNED_RE.some((re) => re.test(text));
}

export function hasOutcome(text: string): boolean {
  try {
    const t = String(text);
    return OUTCOME_RE.some((re) => re.test(t));
  } catch {
    return false;
  }
}

/** Returns `text` only if it is short, free of banned and outcome wording, and uses only numbers from the facts. */
export function guardExplanation(text: string, facts: { numbers: number[] }, fallback: string): string {
  try {
    if (typeof text !== 'string') return fallback;
    const t = text.trim();
    if (!t || wordCount(t) > MAX_WORDS || hasBanned(t) || hasOutcome(t)) return fallback;
    const known = Array.isArray(facts?.numbers) ? facts.numbers : [];
    if (!numbersIn(t).every((n) => known.includes(n))) return fallback;
    return t;
  } catch {
    return fallback;
  }
}
