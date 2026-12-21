import { idToken } from './auth';
import { config } from './config';

export interface Doc<T = unknown> {
  sk: string;
  updatedAt: number;
  deleted?: boolean;
  data?: T;
}

async function request<T>(method: 'GET' | 'POST' | 'DELETE', body?: unknown, path = '/items'): Promise<T> {
  const token = await idToken();
  const res = await fetch(`${config().apiUrl}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `API error ${res.status}`);
  }
  return (await res.json()) as T;
}

export async function fetchAll(): Promise<Doc[]> {
  return (await request<{ items: Doc[] }>('GET')).items;
}

/** Delete every record the signed-in user has stored. */
export async function deleteAccountData(): Promise<void> {
  await request('DELETE', undefined, '/account');
}

export async function putDocs(docs: Doc[]): Promise<void> {
  for (let i = 0; i < docs.length; i += 25) {
    await request('POST', { items: docs.slice(i, i + 25) });
  }
}
