import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('shared.ts', () => {
  it('is a banner plus an exact copy of infra/lambda/coach-shared.ts', () => {
    const app = readFileSync(new URL('./shared.ts', import.meta.url), 'utf8');
    const infra = readFileSync(new URL('../../../../infra/lambda/coach-shared.ts', import.meta.url), 'utf8');
    expect(app.endsWith(infra)).toBe(true);
    const banner = app.slice(0, app.length - infra.length);
    expect(banner.split('\n').every((l) => l === '' || l.startsWith('//'))).toBe(true);
  });
});
