/**
 * What happens between one logged set and the next item:
 * - plyometrics, same exercise: up to 2:00 (program timing); new exercise: no rest
 * - strength, same weighted exercise: normal break (settings.restSec)
 * - strength, moving to a new strength exercise: 2:00 setup pause ("Get set up", what to load)
 * - checklist steps (warm-up run, stretches) or end of workout: none
 */
import type { Session } from './types';

export type BreakKind = 'none' | 'rest' | 'setup' | 'program';

export const SETUP_PAUSE_SEC = 120;
export const PROGRAM_REST_SEC = 120;

export function breakAfterLog(session: Session, prevIdx: number, nextIdx: number, restSec: number): { kind: BreakKind; sec: number } {
  const prev = session.items[prevIdx];
  const next = session.items[nextIdx];
  if (!prev || !next || nextIdx === -1) return { kind: 'none', sec: 0 };
  if (session.type === 'jump') return prevIdx === nextIdx ? { kind: 'program', sec: PROGRAM_REST_SEC } : { kind: 'none', sec: 0 };
  if (session.type !== 'strength') return { kind: 'none', sec: 0 };
  if (prev.tracking === 'check' || next.tracking === 'check') return { kind: 'none', sec: 0 };
  if (prevIdx !== nextIdx) return { kind: 'setup', sec: SETUP_PAUSE_SEC };
  return restSec > 0 ? { kind: 'rest', sec: restSec } : { kind: 'none', sec: 0 };
}
