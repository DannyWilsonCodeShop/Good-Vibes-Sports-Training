import { App } from 'aws-cdk-lib';
import { GoodVibesStack } from '../lib/good-vibes-stack';

const app = new App();
new GoodVibesStack(app, 'GoodVibesSportsTraining', {
  env: { account: '463470937777', region: 'us-east-1' },
  description: 'Good Vibes Sports Training: Cognito, HTTP API + Lambda, DynamoDB, S3 + CloudFront',
});
