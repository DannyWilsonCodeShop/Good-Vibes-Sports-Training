// Writes app/public/config.json from the CDK stack outputs (infra/outputs.json).
// The iOS app bundles this file, so run it before `npm run build:ios`.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outputs = JSON.parse(readFileSync(join(here, '../../infra/outputs.json'), 'utf8')).GoodVibesSportsTraining;
const config = {
  region: 'us-east-1',
  userPoolId: outputs.UserPoolId,
  userPoolClientId: outputs.UserPoolClientId,
  apiUrl: outputs.ApiUrl,
};
writeFileSync(join(here, '../public/config.json'), JSON.stringify(config, null, 2) + '\n');
console.log('Wrote public/config.json', config);
