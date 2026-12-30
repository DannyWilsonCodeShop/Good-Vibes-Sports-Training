import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResultV2 } from 'aws-lambda';
import { ALLOWED, guardExplanation, validateIntake } from './coach-shared';

export const DAILY_LIMIT = 20;
const TIMEOUT_MS = 8000;

type Sender = { send: (cmd: any, opts?: any) => Promise<any> };
let bedrock: Sender = new BedrockRuntimeClient({});
let db: Sender = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
/** Test hooks. */
export function setClients(c: { bedrock?: Sender; db?: Sender }): void {
  if (c.bedrock) bedrock = c.bedrock;
  if (c.db) db = c.db;
}

const json = (statusCode: number, body: unknown): APIGatewayProxyResultV2 => ({
  statusCode,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

const SCOPE =
  'You help schedule training for a sports training app. Talk only about scheduling and movement. ' +
  'Never give health, diet, weight, body or medical advice. Make no promises or guarantees. ' +
  'Never say what training will do for the user, how they will feel, or what they will gain.';

const PARSE_PROMPT =
  `${SCOPE} Read the user's text and return ONLY a JSON object, with no other text, using any of these keys when the text states them: ` +
  `goals (up to 2 of ${ALLOWED.goals.join('|')}), ` +
  `level (object with keys lifting, running, yoga; each ${ALLOWED.levels.join('|')}), ` +
  `days (weekday numbers 0-6, 0 = Monday), backToBack (boolean), minutes (${ALLOWED.minutes.join('|')}), ` +
  `equipment (object with boolean keys ${ALLOWED.equipmentKeys.join(', ')}), ` +
  `sport (object with boolean keys ${ALLOWED.sportKeys.join(', ')}), ` +
  `avoid (array of ${ALLOWED.planTypes.join('|')}), skip (array of ${ALLOWED.skip.join('|')}), ` +
  'canRun20 (boolean), yogaDay (boolean), adjust (boolean), note (short string). Omit keys you are unsure about.';

const EXPLAIN_PROMPT =
  `${SCOPE} Write plain text of at most 80 words that explains the training plan to the user. ` +
  'Use only the facts and numbers given. Use a neutral, friendly tone and speak to the user as "you". No lists, no markdown. ' +
  'Describe only what is on the schedule: which workouts, on which days, how many, which phase, and the goals the user chose. ' +
  'Never say what the training will do for the user, how they will feel, or what they will gain. ' +
  'Do not use words like help, build, improve, develop, results, stronger or fitter. ' +
  'Allowed example: "This week has 4 workouts: Strength on Monday and Thursday, a run on Tuesday and yoga on Saturday. Your goal is strength." ' +
  'Allowed example: "Week 1 is the Foundation phase, with 3 workouts. Your goals are running and mobility." ' +
  'Forbidden example: "This routine is designed to help you build a solid training base across different movement types over the coming weeks." ' +
  'Forbidden example: "You\'ll get stronger and feel great."';

type Parsed =
  | { action: 'parse'; text: string }
  | { action: 'explain'; kind: 'program' | 'week'; facts: { lines: string[]; numbers: number[] }; fallback: string };

function parseBody(raw: string | undefined): Parsed | null {
  try {
    const b = JSON.parse(raw ?? '');
    if (typeof b !== 'object' || b === null) return null;
    if (b.action === 'parse') {
      if (typeof b.text !== 'string' || !b.text.trim() || b.text.length > 500) return null;
      return { action: 'parse', text: b.text };
    }
    if (b.action === 'explain') {
      const f = b.facts;
      if (b.kind !== 'program' && b.kind !== 'week') return null;
      if (typeof f !== 'object' || f === null) return null;
      if (!Array.isArray(f.lines) || f.lines.length > 20) return null;
      if (!f.lines.every((l: unknown) => typeof l === 'string' && l.length <= 120)) return null;
      if (!Array.isArray(f.numbers) || f.numbers.length > 40) return null;
      if (!f.numbers.every((n: unknown) => typeof n === 'number' && Number.isFinite(n))) return null;
      if (typeof b.fallback !== 'string' || b.fallback.length > 600) return null;
      return { action: 'explain', kind: b.kind, facts: { lines: f.lines, numbers: f.numbers }, fallback: b.fallback };
    }
    return null;
  } catch {
    return null;
  }
}

/** Counts one use for today (UTC). Returns false when the daily limit is reached. */
async function takeUse(sub: string, now: Date): Promise<boolean> {
  const day = now.toISOString().slice(0, 10);
  try {
    await db.send(
      new UpdateCommand({
        TableName: process.env.TABLE_NAME,
        Key: { pk: `USER#${sub}`, sk: `COACHUSE#${day}` },
        UpdateExpression: 'ADD n :one SET #ttl = :ttl',
        ConditionExpression: 'attribute_not_exists(n) OR n < :limit',
        ExpressionAttributeNames: { '#ttl': 'ttl' },
        ExpressionAttributeValues: { ':one': 1, ':limit': DAILY_LIMIT, ':ttl': Math.floor(now.getTime() / 1000) + 2 * 86400 },
      }),
    );
    return true;
  } catch (e) {
    if (e instanceof ConditionalCheckFailedException || (e as { name?: string })?.name === 'ConditionalCheckFailedException') return false;
    throw e;
  }
}

function firstJsonObject(text: string): unknown {
  const start = text.indexOf('{');
  if (start < 0) return undefined;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) {
      try {
        return JSON.parse(text.slice(start, i + 1));
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

class Timeout extends Error {}

async function callModel(system: string, user: string): Promise<string> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
  try {
    const res = await bedrock.send(
      new ConverseCommand({
        modelId: process.env.COACH_MODEL_ID,
        system: [{ text: system }],
        messages: [{ role: 'user', content: [{ text: user }] }],
        inferenceConfig: { temperature: 0.2, maxTokens: 300 },
      }),
      { abortSignal: ac.signal },
    );
    const parts: Array<{ text?: string }> = res?.output?.message?.content ?? [];
    return parts.map((p) => p.text ?? '').join('');
  } catch (e) {
    if (ac.signal.aborted || ['AbortError', 'TimeoutError'].includes((e as { name?: string })?.name ?? '')) throw new Timeout();
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

function mapError(e: unknown): number {
  if (e instanceof Timeout) return 504;
  const err = e as { name?: string; message?: string };
  const name = err?.name ?? '';
  if (name === 'AccessDeniedException' || name === 'ResourceNotFoundException' || name === 'ThrottlingException') return 503;
  if (name === 'ValidationException' && /access|model|not (?:authorized|enabled|supported)/i.test(err?.message ?? '')) return 503;
  return 502;
}

/** POST /coach. Never logs the request text or the model output. */
export async function handler(event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> {
  const t0 = Date.now();
  let action = 'unknown';
  const done = (status: number, body: unknown): APIGatewayProxyResultV2 => {
    console.log(JSON.stringify({ action, status, ms: Date.now() - t0 }));
    return json(status, body);
  };
  const sub = event.requestContext?.authorizer?.jwt?.claims?.sub;
  if (typeof sub !== 'string' || !sub) return done(401, { error: 'Unauthorized' });
  const body = parseBody(event.isBase64Encoded && event.body ? Buffer.from(event.body, 'base64').toString('utf8') : event.body);
  if (!body) return done(400, { error: 'bad request' });
  action = body.action;
  try {
    if (!(await takeUse(sub, new Date()))) return done(429, { error: 'limit' });
    if (body.action === 'parse') {
      const out = await callModel(PARSE_PROMPT, body.text);
      return done(200, { answers: validateIntake(firstJsonObject(out)) });
    }
    const user = `Kind: ${body.kind}\nFacts:\n${body.facts.lines.join('\n')}\nNumbers you may use: ${body.facts.numbers.join(', ')}`;
    const out = await callModel(EXPLAIN_PROMPT, user);
    const text = guardExplanation(out, body.facts, body.fallback);
    return done(200, { text, guarded: text !== out.trim() });
  } catch (e) {
    return done(mapError(e), { error: mapError(e) === 503 ? 'unavailable' : mapError(e) === 504 ? 'timeout' : 'error' });
  }
}
