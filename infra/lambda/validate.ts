/**
 * Input validation for the items API. Every item belongs to the signed-in user; the client
 * only chooses the sort key (sk) inside the user's own partition.
 *
 * Sort key layout (single-table design):
 *   SETTINGS                          user settings
 *   PLANS                             strength day plans
 *   SESSION#<startedAt ISO>#<id>      one workout (strength, jump or basketball), with per-exercise
 *                                     sets, start/end times and active seconds
 *   JUMPHT#<date>#<id>                one vertical-jump measurement
 *   BODYWT#<date>#<id>                one body-weight entry
 *   COACH#PROFILE, COACH#PROGRAM      coach answers, training program (4 KB each)
 *   COACH#WEEK#<programId>#<NN>       one program week (4 KB)
 *   PTTEST#<date>#<id>                one fitness test (2 KB)
 *   CHECKIN#<weekStart>               one weekly check-in (2 KB)
 *   PHOTO#<date>#<id>                 one progress-photo record (2 KB)
 */

export interface IncomingItem {
  sk: string;
  updatedAt: number;
  deleted?: boolean;
  data?: unknown;
}

export const MAX_ITEMS_PER_REQUEST = 25;
export const MAX_ITEM_BYTES = 100_000;

export const MAX_COACH_ITEM_BYTES = 4_000;
export const MAX_SMALL_ITEM_BYTES = 2_000;

const DATE = '\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])';
const SK_PATTERN = new RegExp(
  '^(SETTINGS|PLANS|SESSION#[0-9TZ:.\\-]{10,30}#[A-Za-z0-9\\-]{1,64}|(JUMPHT|BODYWT)#\\d{4}-\\d{2}-\\d{2}#[A-Za-z0-9\\-]{1,64}' +
    '|COACH#(PROFILE|PROGRAM)|COACH#WEEK#[A-Za-z0-9\\-]{1,64}#\\d{2}' +
    `|(PTTEST|PHOTO)#${DATE}#[A-Za-z0-9\\-]{1,64}|CHECKIN#${DATE})$`,
);

export function isValidSk(sk: unknown): sk is string {
  return typeof sk === 'string' && sk.length <= 200 && SK_PATTERN.test(sk);
}

/** Size limit for an item, by sort-key prefix. */
export function maxItemBytes(sk: string): number {
  if (sk.startsWith('COACH#')) return MAX_COACH_ITEM_BYTES;
  if (/^(PTTEST|CHECKIN|PHOTO)#/.test(sk)) return MAX_SMALL_ITEM_BYTES;
  return MAX_ITEM_BYTES;
}

/** Items that must hold a plain object (not an array). */
const OBJECT_ONLY = /^(COACH|PTTEST|CHECKIN|PHOTO)#/;

export type ValidationResult = { ok: true; items: IncomingItem[] } | { ok: false; error: string };

export function validateWrite(body: unknown): ValidationResult {
  if (!body || typeof body !== 'object' || !Array.isArray((body as { items?: unknown }).items)) {
    return { ok: false, error: 'Body must be {"items": [...]}' };
  }
  const raw = (body as { items: unknown[] }).items;
  if (raw.length === 0) return { ok: false, error: 'No items' };
  if (raw.length > MAX_ITEMS_PER_REQUEST) return { ok: false, error: `At most ${MAX_ITEMS_PER_REQUEST} items per request` };

  const items: IncomingItem[] = [];
  const seen = new Set<string>();
  for (const it of raw) {
    if (!it || typeof it !== 'object') return { ok: false, error: 'Each item must be an object' };
    const { sk, updatedAt, deleted, data } = it as Record<string, unknown>;
    if (!isValidSk(sk)) return { ok: false, error: `Invalid sk: ${String(sk).slice(0, 80)}` };
    if (seen.has(sk)) return { ok: false, error: `Duplicate sk: ${sk}` };
    seen.add(sk);
    if (typeof updatedAt !== 'number' || !Number.isFinite(updatedAt) || updatedAt <= 0) {
      return { ok: false, error: `Invalid updatedAt for ${sk}` };
    }
    if (deleted !== undefined && typeof deleted !== 'boolean') return { ok: false, error: `Invalid deleted for ${sk}` };
    if (!deleted && (data === undefined || data === null || typeof data !== 'object')) {
      return { ok: false, error: `Missing data for ${sk}` };
    }
    if (!deleted && OBJECT_ONLY.test(sk) && Array.isArray(data)) return { ok: false, error: `Data must be an object for ${sk}` };
    if (JSON.stringify(data ?? null).length > maxItemBytes(sk)) return { ok: false, error: `Item too large: ${sk}` };
    items.push({ sk, updatedAt, deleted: deleted === true, data: deleted ? undefined : data });
  }
  return { ok: true, items };
}

export function isValidPrefix(prefix: unknown): prefix is string {
  return typeof prefix === 'string' && /^(SETTINGS|PLANS|SESSION#?|JUMPHT#?|BODYWT#?|COACH#?|PTTEST#?|CHECKIN#?|PHOTO#?)[0-9A-Za-z#:.\-]{0,60}$/.test(prefix);
}
