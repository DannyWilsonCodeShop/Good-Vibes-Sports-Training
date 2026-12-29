import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./auth', () => ({ idToken: async () => 'tok' }));
vi.mock('./config', () => ({ config: () => ({ apiUrl: 'https://api.test' }) }));

import { explainWithAI, lastCoachError, parseIntake } from './coach';

const facts = { lines: ['Program length: 12 weeks'], numbers: [12] };
const reply = (status: number, body: unknown = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

beforeEach(() => vi.stubGlobal('fetch', vi.fn()));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const mockFetch = () => globalThis.fetch as unknown as ReturnType<typeof vi.fn>;

describe('parseIntake', () => {
  it('sends the token and validates the answers again', async () => {
    mockFetch().mockResolvedValue(reply(200, { answers: { goals: ['run', 'bogus'], minutes: 45, extra: 1 } }));
    expect(await parseIntake('I want to run')).toEqual({ goals: ['run'], minutes: 45 });
    const [url, init] = mockFetch().mock.calls[0];
    expect(url).toBe('https://api.test/coach');
    expect(init.headers.authorization).toBe('Bearer tok');
    expect(JSON.parse(init.body)).toEqual({ action: 'parse', text: 'I want to run' });
    expect(lastCoachError).toBeNull();
  });

  it.each([
    [429, 'limit'],
    [503, 'unavailable'],
    [504, 'timeout'],
    [502, 'unavailable'],
  ])('returns null on %i and records %s', async (status, reason) => {
    mockFetch().mockResolvedValue(reply(status));
    expect(await parseIntake('x')).toBeNull();
    expect(lastCoachError).toBe(reason);
  });

  it('returns null on a network error', async () => {
    mockFetch().mockRejectedValue(new TypeError('offline'));
    expect(await parseIntake('x')).toBeNull();
    expect(lastCoachError).toBe('network');
  });

  it('aborts after 8 seconds', async () => {
    vi.useFakeTimers();
    mockFetch().mockImplementation(
      (_u: string, init: RequestInit) =>
        new Promise((_res, rej) => init.signal!.addEventListener('abort', () => rej(new DOMException('a', 'AbortError')))),
    );
    const p = parseIntake('x');
    await vi.advanceTimersByTimeAsync(8000);
    expect(await p).toBeNull();
    expect(lastCoachError).toBe('timeout');
  });
});

describe('explainWithAI', () => {
  it('uses the AI text when it passes the guardrail', async () => {
    mockFetch().mockResolvedValue(reply(200, { text: 'A 12 week plan.', guarded: false }));
    expect(await explainWithAI('program', facts, 'fb')).toEqual({ text: 'A 12 week plan.', ai: true });
  });
  it('falls back when the text uses a number not in the facts', async () => {
    mockFetch().mockResolvedValue(reply(200, { text: 'A 13 week plan.', guarded: false }));
    expect(await explainWithAI('program', facts, 'fb')).toEqual({ text: 'fb', ai: false });
  });
  it('falls back on banned words, server guard flag and errors', async () => {
    mockFetch().mockResolvedValue(reply(200, { text: 'This will cure you.' }));
    expect((await explainWithAI('week', facts, 'fb')).ai).toBe(false);
    mockFetch().mockResolvedValue(reply(200, { text: 'ok', guarded: true }));
    expect(await explainWithAI('week', facts, 'fb')).toEqual({ text: 'fb', ai: false });
    mockFetch().mockResolvedValue(reply(429));
    expect(await explainWithAI('week', facts, 'fb')).toEqual({ text: 'fb', ai: false });
    expect(lastCoachError).toBe('limit');
  });
});
