import type { Doc } from './api';

/**
 * Merge server docs into local docs, last write wins by updatedAt.
 * Local docs still waiting to upload (in the outbox) win when they are newer.
 */
export function mergeDocs(local: Record<string, Doc>, remote: Doc[]): Record<string, Doc> {
  const out = { ...local };
  for (const r of remote) {
    const l = out[r.sk];
    if (!l || r.updatedAt > l.updatedAt) out[r.sk] = r;
  }
  return out;
}
