import { describe, expect, it } from 'vitest';
import { mergeDocs } from './merge';

describe('mergeDocs', () => {
  it('takes newer remote docs, keeps newer local ones', () => {
    const local = {
      A: { sk: 'A', updatedAt: 10, data: { v: 'local' } },
      B: { sk: 'B', updatedAt: 30, data: { v: 'local' } },
    };
    const out = mergeDocs(local, [
      { sk: 'A', updatedAt: 20, data: { v: 'remote' } },
      { sk: 'B', updatedAt: 25, data: { v: 'remote' } },
      { sk: 'C', updatedAt: 5, deleted: true },
    ]);
    expect(out.A.data).toEqual({ v: 'remote' });
    expect(out.B.data).toEqual({ v: 'local' });
    expect(out.C.deleted).toBe(true);
  });
});
