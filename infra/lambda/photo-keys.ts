// Pure photo key rules. No AWS imports, so tests can use them directly.

/** RFC 4122 UUID, versions 1-5, either case. */
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Cognito subs are UUIDs; accept a slightly wider safe charset. */
export const SUB_RE = /^[A-Za-z0-9-]{1,64}$/;

export const photoKey = (sub: string, id: string): string => `photos/${sub}/${id}.jpg`;

/** True only when `key` is exactly photoKey(sub, id) for a valid UUID id. */
export function isOwnKey(sub: unknown, key: unknown): boolean {
  if (typeof sub !== 'string' || typeof key !== 'string' || !SUB_RE.test(sub)) return false;
  const prefix = `photos/${sub}/`;
  if (!key.startsWith(prefix) || !key.endsWith('.jpg')) return false;
  const id = key.slice(prefix.length, key.length - '.jpg'.length);
  return UUID_RE.test(id) && key === photoKey(sub, id);
}
