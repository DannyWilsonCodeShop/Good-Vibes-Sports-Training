import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResultV2 } from 'aws-lambda';
import { SUB_RE, UUID_RE, isOwnKey, photoKey } from './photo-keys';

export { SUB_RE, UUID_RE, isOwnKey, photoKey };

export const MAX_BYTES = 2_000_000;
export const UPLOAD_EXPIRES = 300;
export const DOWNLOAD_EXPIRES = 900;

const s3 = new S3Client({});

const json = (statusCode: number, body: unknown): APIGatewayProxyResultV2 => ({
  statusCode,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

function parseBody(event: APIGatewayProxyEventV2WithJWTAuthorizer): Record<string, unknown> | null {
  if (!event.body) return {};
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body;
    const v = JSON.parse(raw);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function handler(event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> {
  const sub = event.requestContext.authorizer?.jwt?.claims?.sub;
  if (typeof sub !== 'string' || !SUB_RE.test(sub)) return json(401, { error: 'Unauthorized' });

  const bucket = process.env.PHOTO_BUCKET;
  if (!bucket) return json(500, { error: 'Server misconfigured' });

  const body = parseBody(event);
  if (!body) return json(400, { error: 'Invalid JSON body' });

  try {
    switch (event.routeKey) {
      case 'POST /photos/upload-url': {
        const { id, bytes } = body;
        if (typeof id !== 'string' || !UUID_RE.test(id)) return json(400, { error: 'Invalid id' });
        if (typeof bytes !== 'number' || !Number.isInteger(bytes) || bytes < 1) return json(400, { error: 'Invalid bytes' });
        if (bytes > MAX_BYTES) return json(413, { error: 'Photo too large' });
        const key = photoKey(sub, id);
        const url = await getSignedUrl(
          s3,
          new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: 'image/jpeg', ContentLength: bytes }),
          { expiresIn: UPLOAD_EXPIRES },
        );
        return json(200, { url, key, headers: { 'Content-Type': 'image/jpeg' } });
      }
      case 'POST /photos/download-url': {
        if (!isOwnKey(sub, body.key)) return json(403, { error: 'Forbidden' });
        const url = await getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket, Key: body.key as string }), {
          expiresIn: DOWNLOAD_EXPIRES,
        });
        return json(200, { url });
      }
      case 'DELETE /photos': {
        const key = body.key ?? event.queryStringParameters?.key;
        if (!isOwnKey(sub, key)) return json(403, { error: 'Forbidden' });
        await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key as string }));
        return json(200, { deleted: true });
      }
      default:
        return json(404, { error: 'Not found' });
    }
  } catch {
    console.error('photos error', event.routeKey);
    return json(500, { error: 'Internal error' });
  }
}
