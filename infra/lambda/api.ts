import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  BatchWriteCommand,
  DynamoDBDocumentClient,
  PutCommand,
  QueryCommand,
  type QueryCommandInput,
} from '@aws-sdk/lib-dynamodb';
import { DeleteObjectsCommand, ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3';
import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResultV2 } from 'aws-lambda';
import { isValidPrefix, validateWrite } from './validate';

const s3 = new S3Client({});

/** Deletes every object under `prefix` (ListObjectsV2 pages, DeleteObjects batches of up to 1000). */
export async function deletePrefix(client: Pick<S3Client, 'send'>, bucket: string, prefix: string): Promise<number> {
  let deleted = 0;
  let ContinuationToken: string | undefined;
  do {
    const res = await client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken }));
    const keys = (res.Contents ?? []).flatMap((o) => (o.Key ? [{ Key: o.Key }] : []));
    for (let i = 0; i < keys.length; i += 1000) {
      const batch = keys.slice(i, i + 1000);
      const out = await client.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: batch, Quiet: true } }));
      if (out.Errors?.length) throw new Error(`Could not delete ${out.Errors.length} photo objects`);
      deleted += batch.length;
    }
    ContinuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (ContinuationToken);
  return deleted;
}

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
    if (event.routeKey === 'DELETE /account') {
      let deleted = 0;
      let ExclusiveStartKey: QueryCommandInput['ExclusiveStartKey'];
      do {
        const res = await db.send(
          new QueryCommand({
            TableName: TABLE,
            KeyConditionExpression: 'pk = :pk',
            ExpressionAttributeValues: { ':pk': pk },
            ProjectionExpression: 'pk, sk',
            ExclusiveStartKey,
          }),
        );
        const keys = (res.Items ?? []).map((it) => ({ pk: it.pk, sk: it.sk }));
        for (let i = 0; i < keys.length; i += 25) {
          let batch = keys.slice(i, i + 25).map((Key) => ({ DeleteRequest: { Key } }));
          for (let attempt = 0; batch.length && attempt < 5; attempt++) {
            const out = await db.send(new BatchWriteCommand({ RequestItems: { [TABLE]: batch } }));
            batch = (out.UnprocessedItems?.[TABLE] ?? []) as typeof batch;
            if (batch.length) await new Promise((r) => setTimeout(r, 100 * 2 ** attempt));
          }
          if (batch.length) throw new Error('Could not delete every item');
          deleted += keys.slice(i, i + 25).length;
        }
        ExclusiveStartKey = res.LastEvaluatedKey;
      } while (ExclusiveStartKey);
      console.log('Account data deleted', { items: deleted });

      // Progress photos live in S3 under photos/<sub>/. A failure returns 500 so the user can retry.
      const bucket = process.env.PHOTO_BUCKET;
      let photos = 0;
      if (bucket) {
        try {
          photos = await deletePrefix(s3, bucket, `photos/${sub}/`);
        } catch (e) {
          console.error('Photo deletion failed', e instanceof Error ? e.name : 'Error');
          return json(500, { error: 'Could not delete photos' });
        }
        console.log('Account photos deleted', { photos });
      }
      return json(200, { deleted, photos });
    }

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
