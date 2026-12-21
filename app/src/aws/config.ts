/** Runtime config written by the CDK deploy to /config.json (and to public/config.json for local dev). */
export interface AwsConfig {
  region: string;
  userPoolId: string;
  userPoolClientId: string;
  apiUrl: string;
}

let cached: AwsConfig | null = null;

export async function loadConfig(): Promise<AwsConfig> {
  if (cached) return cached;
  const res = await fetch('/config.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('Missing /config.json. Deploy the infra stack or run infra/scripts/write-dev-config.');
  const c = (await res.json()) as AwsConfig;
  if (!c.region || !c.userPoolClientId || !c.apiUrl) throw new Error('config.json is incomplete');
  cached = c;
  return c;
}

export function config(): AwsConfig {
  if (!cached) throw new Error('Config not loaded');
  return cached;
}
