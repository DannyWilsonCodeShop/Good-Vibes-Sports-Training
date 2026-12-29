/** Client for the AI_Service (POST /coach). Every failure degrades to null / the fallback text (Requirement 8.5). */
import { guardExplanation, validateIntake, type IntakeAnswers } from '../engine/coach/shared';
import { idToken } from './auth';
import { config } from './config';

export const COACH_TIMEOUT_MS = 8000;
export type CoachErrorReason = 'limit' | 'unavailable' | 'timeout' | 'network';

/** Reason for the most recent failure, or null after a success. The UI uses it for a message. */
export let lastCoachError: CoachErrorReason | null = null;

class CoachFailure extends Error {
  constructor(readonly reason: CoachErrorReason) {
    super(reason);
  }
}

async function post<T>(body: unknown): Promise<T> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), COACH_TIMEOUT_MS);
  try {
    const token = await idToken();
    const res = await fetch(`${config().apiUrl}/coach`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    if (res.status === 429) throw new CoachFailure('limit');
    if (res.status === 504) throw new CoachFailure('timeout');
    if (!res.ok) throw new CoachFailure('unavailable');
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof CoachFailure) throw e;
    if (ctl.signal.aborted || (e as { name?: string })?.name === 'AbortError') throw new CoachFailure('timeout');
    throw new CoachFailure('network');
  } finally {
    clearTimeout(timer);
  }
}

/** Free text to answers. Returns null when the service is unavailable or returns nothing usable. */
export async function parseIntake(text: string): Promise<Partial<IntakeAnswers> | null> {
  try {
    const r = await post<{ answers?: unknown }>({ action: 'parse', text });
    const answers = validateIntake(r?.answers);
    lastCoachError = null;
    return Object.keys(answers).length ? answers : null;
  } catch (e) {
    lastCoachError = e instanceof CoachFailure ? e.reason : 'network';
    return null;
  }
}

/** AI wording of the facts, or the fallback (template) text with ai = false. */
export async function explainWithAI(
  kind: 'program' | 'week',
  facts: { lines: string[]; numbers: number[] },
  fallback: string,
): Promise<{ text: string; ai: boolean }> {
  try {
    const r = await post<{ text?: unknown; guarded?: boolean }>({ action: 'explain', kind, facts, fallback });
    lastCoachError = null;
    if (r?.guarded || typeof r?.text !== 'string') return { text: fallback, ai: false };
    const text = guardExplanation(r.text, facts, fallback);
    return text === fallback ? { text: fallback, ai: false } : { text, ai: true };
  } catch (e) {
    lastCoachError = e instanceof CoachFailure ? e.reason : 'network';
    return { text: fallback, ai: false };
  }
}
