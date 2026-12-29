import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handler, setClients } from './coach';

const SECRET = 'SECRET-USER-TEXT-xyz';
const mk = (body: unknown, sub: string | null = 'u1') =>
  ({
    body: typeof body === 'string' ? body : JSON.stringify(body),
    requestContext: { authorizer: { jwt: { claims: sub ? { sub } : {} } } },
  }) as never;
const call = async (ev: never) => {
  const r = (await handler(ev)) as { statusCode: number; body: string };
  return { status: r.statusCode, body: JSON.parse(r.body) };
};
const modelText = (text: string) => ({ output: { message: { content: [{ text }] } } });

let bedrockSend: ReturnType<typeof vi.fn>;
let dbSend: ReturnType<typeof vi.fn>;
let log: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  process.env.TABLE_NAME = 'T';
  process.env.COACH_MODEL_ID = 'model-x';
  bedrockSend = vi.fn();
  dbSend = vi.fn().mockResolvedValue({});
  setClients({ bedrock: { send: bedrockSend }, db: { send: dbSend } });
  log = vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const explainBody = (over: object = {}) => ({
  action: 'explain',
  kind: 'week',
  facts: { lines: ['3 workouts'], numbers: [3] },
  fallback: 'Fallback text.',
  ...over,
});

describe('coach handler', () => {
  it('401 without sub', async () => {
    expect((await call(mk({ action: 'parse', text: 'x' }, null))).status).toBe(401);
  });
  it('400 on bad bodies', async () => {
    for (const b of ['nope', { action: 'x' }, { action: 'parse', text: 'a'.repeat(501) }, explainBody({ kind: 'year' }), explainBody({ fallback: 'a'.repeat(601) })]) {
      expect((await call(mk(b))).status).toBe(400);
    }
    expect(bedrockSend).not.toHaveBeenCalled();
  });
  it('429 over the daily limit', async () => {
    dbSend.mockRejectedValue(new ConditionalCheckFailedException({ message: 'x', $metadata: {} }));
    const r = await call(mk({ action: 'parse', text: 'x' }));
    expect(r).toEqual({ status: 429, body: { error: 'limit' } });
    expect(bedrockSend).not.toHaveBeenCalled();
  });
  it('uses the counter key and limit', async () => {
    bedrockSend.mockResolvedValue(modelText('{}'));
    await call(mk({ action: 'parse', text: 'x' }));
    const input = dbSend.mock.calls[0][0].input;
    expect(input.Key.pk).toBe('USER#u1');
    expect(input.Key.sk).toMatch(/^COACHUSE#\d{4}-\d{2}-\d{2}$/);
    expect(input.ExpressionAttributeValues[':limit']).toBe(20);
  });
  it('parse success validates the answers', async () => {
    bedrockSend.mockResolvedValue(modelText('Sure! {"goals":["run","x"],"minutes":45,"bad":1} done'));
    const r = await call(mk({ action: 'parse', text: 'x' }));
    expect(r).toEqual({ status: 200, body: { answers: { goals: ['run'], minutes: 45 } } });
    const cmd = bedrockSend.mock.calls[0][0].input;
    expect(cmd.modelId).toBe('model-x');
    expect(cmd.inferenceConfig).toEqual({ temperature: 0.2, maxTokens: 300 });
  });
  it('parse with bad JSON returns empty answers', async () => {
    bedrockSend.mockResolvedValue(modelText('{not json'));
    expect(await call(mk({ action: 'parse', text: 'x' }))).toEqual({ status: 200, body: { answers: {} } });
  });
  it('explain passes good text and guards bad text', async () => {
    bedrockSend.mockResolvedValue(modelText('You have 3 workouts.'));
    expect((await call(mk(explainBody()))).body).toEqual({ text: 'You have 3 workouts.', guarded: false });
    bedrockSend.mockResolvedValue(modelText('You have 9 workouts for your health.'));
    expect((await call(mk(explainBody()))).body).toEqual({ text: 'Fallback text.', guarded: true });
  });
  it('maps Bedrock errors', async () => {
    bedrockSend.mockRejectedValue(Object.assign(new Error('no'), { name: 'AccessDeniedException' }));
    expect(await call(mk({ action: 'parse', text: 'x' }))).toEqual({ status: 503, body: { error: 'unavailable' } });
    bedrockSend.mockRejectedValue(Object.assign(new Error('x'), { name: 'ThrottlingException' }));
    expect((await call(mk({ action: 'parse', text: 'x' }))).status).toBe(503);
    bedrockSend.mockRejectedValue(new Error('boom'));
    expect((await call(mk({ action: 'parse', text: 'x' }))).status).toBe(502);
  });
  it('504 on timeout', async () => {
    vi.useFakeTimers();
    bedrockSend.mockImplementation(
      (_c: unknown, o: { abortSignal: AbortSignal }) =>
        new Promise((_res, rej) => o.abortSignal.addEventListener('abort', () => rej(Object.assign(new Error('a'), { name: 'AbortError' })))),
    );
    const p = call(mk({ action: 'parse', text: 'x' }));
    await vi.advanceTimersByTimeAsync(8001);
    expect((await p).status).toBe(504);
    vi.useRealTimers();
  });
  it('never logs the input text or model output', async () => {
    bedrockSend.mockResolvedValue(modelText('{"note":"MODEL-OUT"}'));
    await call(mk({ action: 'parse', text: SECRET }));
    const logged = [log, vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')].flatMap((s) => s.mock.calls).join(' ');
    expect(logged).not.toContain(SECRET);
    expect(logged).not.toContain('MODEL-OUT');
    expect(log).toHaveBeenCalledWith(expect.stringContaining('"action":"parse"'));
  });
});
