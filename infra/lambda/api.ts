import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, QueryCommand, type QueryCommandInput } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResultV2 } from 'aws-lambda';
import { isValidPrefix, validateWrite } from './validate';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
});
const TABLE = process.env.TABLE_NAME!;

const json = (statusCode: number, body: unknown): APIGatewayProxyResultV2 => ({
  statusCode,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

/**
 * GET  /items[?prefix=SESSION#]  -> all of the caller's items (optionally by sort-key prefix)
 * POST /items {items:[{sk, updatedAt, data?, deleted?}]}
 *      -> upserts, last write wins by updatedAt. Deletes are kept as tombstones so other devices see them.
 */
export async function handler(event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> {
  const sub = event.requestContext.authorizer?.jwt?.claims?.sub;
  if (typeof sub !== 'string' || !sub) return json(401, { error: 'Unauthorized' });
  const pk = `USER#${sub}`;

  try {
    if (event.requestContext.http.method === 'GET') {
      const prefix = event.queryStringParameters?.prefix;
      if (prefix !== undefined && !isValidPrefix(prefix)) return json(400, { error: 'Invalid prefix' });
      const items: Record<string, unknown>[] = [];
      let ExclusiveStartKey: QueryCommandInput['ExclusiveStartKey'];
      do {
        const res = await db.send(
          new QueryCommand({
            TableName: TABLE,
            KeyConditionExpression: prefix ? 'pk = :pk AND begins_with(sk, :p)' : 'pk = :pk',
            ExpressionAttributeValues: prefix ? { ':pk': pk, ':p': prefix } : { ':pk': pk },
            ExclusiveStartKey,
          }),
        );
        for (const it of res.Items ?? []) {
          items.push({ sk: it.sk, updatedAt: it.updatedAt, deleted: it.deleted === true, data: it.data });
        }
        ExclusiveStartKey = res.LastEvaluatedKey;
      } while (ExclusiveStartKey);
      return json(200, { items });
    }

    if (event.requestContext.http.method === 'POST') {
      let body: unknown;
      try {
        body = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString() : (event.body ?? ''));
      } catch {
        return json(400, { error: 'Invalid JSON' });
      }
      const v = validateWrite(body);
      if (!v.ok) return json(400, { error: v.error });

      const results = await Promise.all(
        v.items.map(async (it) => {
          try {
            await db.send(
              new PutCommand({
                TableName: TABLE,
                Item: { pk, sk: it.sk, updatedAt: it.updatedAt, deleted: it.deleted, data: it.data },
                ConditionExpression: 'attribute_not_exists(updatedAt) OR updatedAt < :u',
                ExpressionAttributeValues: { ':u': it.updatedAt },
              }),
            );
            return { sk: it.sk, status: 'saved' as const };
          } catch (e) {
            if (e instanceof ConditionalCheckFailedException) return { sk: it.sk, status: 'stale' as const };
            throw e;
          }
        }),
      );
      return json(200, { results });
    }

    return json(405, { error: 'Method not allowed' });
  } catch (e) {
    console.error('Request failed', e);
    return json(500, { error: 'Server error' });
  }
}
