import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import { CorsHttpMethod, HttpApi, HttpMethod } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpJwtAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { Distribution, ViewerProtocolPolicy } from 'aws-cdk-lib/aws-cloudfront';
import { S3BucketOrigin } from 'aws-cdk-lib/aws-cloudfront-origins';
import { AccountRecovery, UserPool, UserPoolClient } from 'aws-cdk-lib/aws-cognito';
import { AttributeType, BillingMode, Table } from 'aws-cdk-lib/aws-dynamodb';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { Architecture, Runtime } from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import { BlockPublicAccess, Bucket, BucketEncryption, HttpMethods } from 'aws-cdk-lib/aws-s3';
import { BucketDeployment, Source } from 'aws-cdk-lib/aws-s3-deployment';
import type { Construct } from 'constructs';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const appDist = join(here, '../../app/dist');

export class GoodVibesStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    // ---------- Data: one table, every item belongs to one user (pk = USER#<cognito sub>) ----------
    const table = new Table(this, 'Data', {
      partitionKey: { name: 'pk', type: AttributeType.STRING },
      sortKey: { name: 'sk', type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      // Expires the coach's daily usage counters (COACHUSE# items); no other item sets `ttl`.
      timeToLiveAttribute: 'ttl',
      removalPolicy: RemovalPolicy.RETAIN,
    });

    // ---------- Sign-in: one Cognito user per athlete ----------
    const userPool = new UserPool(this, 'Users', {
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      autoVerify: { email: true },
      standardAttributes: { fullname: { required: false, mutable: true } },
      passwordPolicy: { minLength: 8, requireSymbols: false },
      accountRecovery: AccountRecovery.EMAIL_ONLY,
      removalPolicy: RemovalPolicy.RETAIN,
    });
    const client = new UserPoolClient(this, 'WebClient', {
      userPool,
      generateSecret: false,
      authFlows: { userPassword: true, userSrp: true },
      preventUserExistenceErrors: true,
      refreshTokenValidity: Duration.days(30),
    });

    // ---------- Hosting: private S3 bucket behind CloudFront ----------
    const siteBucket = new Bucket(this, 'Site', {
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      encryption: BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });
    const distribution = new Distribution(this, 'Cdn', {
      defaultBehavior: {
        origin: S3BucketOrigin.withOriginAccessControl(siteBucket),
        viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      },
      defaultRootObject: 'index.html',
      errorResponses: [
        { httpStatus: 403, responseHttpStatus: 200, responsePagePath: '/index.html', ttl: Duration.seconds(0) },
        { httpStatus: 404, responseHttpStatus: 200, responsePagePath: '/index.html', ttl: Duration.seconds(0) },
      ],
    });
    const siteUrl = `https://${distribution.distributionDomainName}`;

    // ---------- API: HTTP API + Lambda, protected by Cognito JWTs ----------
    const fn = new NodejsFunction(this, 'ApiFn', {
      entry: join(here, '../lambda/api.ts'),
      runtime: Runtime.NODEJS_22_X,
      architecture: Architecture.ARM_64,
      memorySize: 256,
      timeout: Duration.seconds(10),
      logGroup: new LogGroup(this, 'ApiLogs', {
        retention: RetentionDays.ONE_MONTH,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
      environment: { TABLE_NAME: table.tableName },
      bundling: { minify: true, sourceMap: false },
    });
    table.grantReadWriteData(fn);

    const api = new HttpApi(this, 'Api', {
      corsPreflight: {
        // The iOS app sends requests through native HTTP (CapacitorHttp), so it needs no CORS origin here.
        allowOrigins: [siteUrl, 'http://localhost:5173', 'http://localhost:5199'],
        allowMethods: [CorsHttpMethod.GET, CorsHttpMethod.POST, CorsHttpMethod.DELETE, CorsHttpMethod.OPTIONS],
        allowHeaders: ['authorization', 'content-type'],
        maxAge: Duration.hours(1),
      },
    });
    const authorizer = new HttpJwtAuthorizer('Cognito', userPool.userPoolProviderUrl, {
      jwtAudience: [client.userPoolClientId],
    });
    const integration = new HttpLambdaIntegration('ApiIntegration', fn);
    api.addRoutes({ path: '/items', methods: [HttpMethod.GET, HttpMethod.POST], integration, authorizer });
    // In-app account deletion (App Store guideline 5.1.1(v)): removes all of the caller's data.
    // The app then deletes the Cognito user itself with its access token.
    api.addRoutes({ path: '/account', methods: [HttpMethod.DELETE], integration, authorizer });

    // ---------- AI coach: POST /coach -> Bedrock (Claude Haiku via US inference profile) ----------
    // Haiku 4.5 works in this account today. Haiku 5.5 needs a one-time AWS Marketplace subscription first.
    const coachModelId = 'us.anthropic.claude-haiku-4-5-20251001-v1:0';
    const coachFoundationModelId = coachModelId.replace(/^us\./, '');
    const coachFn = new NodejsFunction(this, 'CoachFn', {
      entry: join(here, '../lambda/coach.ts'),
      runtime: Runtime.NODEJS_22_X,
      architecture: Architecture.ARM_64,
      memorySize: 256,
      timeout: Duration.seconds(10),
      logGroup: new LogGroup(this, 'CoachLogs', {
        retention: RetentionDays.ONE_MONTH,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
      environment: { TABLE_NAME: table.tableName, COACH_MODEL_ID: coachModelId },
      bundling: { minify: true, sourceMap: false },
    });
    // Converse uses the bedrock:InvokeModel action. The profile routes to us-east-1/us-east-2/us-west-2.
    coachFn.addToRolePolicy(
      new PolicyStatement({
        actions: ['bedrock:InvokeModel'],
        resources: [
          `arn:aws:bedrock:${this.region}:${this.account}:inference-profile/${coachModelId}`,
          ...['us-east-1', 'us-east-2', 'us-west-2'].map(
            (r) => `arn:aws:bedrock:${r}::foundation-model/${coachFoundationModelId}`,
          ),
        ],
      }),
    );
    // Daily request counter (UpdateItem only).
    coachFn.addToRolePolicy(
      new PolicyStatement({ actions: ['dynamodb:UpdateItem'], resources: [table.tableArn] }),
    );
    api.addRoutes({
      path: '/coach',
      methods: [HttpMethod.POST],
      integration: new HttpLambdaIntegration('CoachIntegration', coachFn),
      authorizer,
    });

    // ---- Photos (ai-training-guide 4.3) ----
    const photoBucket = new Bucket(this, 'PhotoBucket', {
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      encryption: BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      versioned: false,
      removalPolicy: RemovalPolicy.RETAIN,
      autoDeleteObjects: false,
      cors: [
        {
          allowedMethods: [HttpMethods.PUT, HttpMethods.GET],
          allowedOrigins: [siteUrl, 'capacitor://localhost', 'http://localhost', 'http://localhost:5173', 'http://localhost:5199'],
          allowedHeaders: ['Content-Type'],
          maxAge: 3000,
        },
      ],
    });
    const photosFn = new NodejsFunction(this, 'PhotosFn', {
      entry: join(here, '../lambda/photos.ts'),
      runtime: Runtime.NODEJS_22_X,
      architecture: Architecture.ARM_64,
      memorySize: 256,
      timeout: Duration.seconds(10),
      logGroup: new LogGroup(this, 'PhotosLogs', {
        retention: RetentionDays.ONE_MONTH,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
      environment: { PHOTO_BUCKET: photoBucket.bucketName },
      bundling: { minify: true, sourceMap: false },
    });
    photosFn.addToRolePolicy(
      new PolicyStatement({
        actions: ['s3:PutObject', 's3:GetObject', 's3:DeleteObject'],
        resources: [photoBucket.arnForObjects('photos/*')],
      }),
    );
    const photosIntegration = new HttpLambdaIntegration('PhotosIntegration', photosFn);
    api.addRoutes({ path: '/photos/upload-url', methods: [HttpMethod.POST], integration: photosIntegration, authorizer });
    api.addRoutes({ path: '/photos/download-url', methods: [HttpMethod.POST], integration: photosIntegration, authorizer });
    api.addRoutes({ path: '/photos', methods: [HttpMethod.DELETE], integration: photosIntegration, authorizer });
    // Account deletion also removes the caller's photos/<sub>/ prefix.
    fn.addEnvironment('PHOTO_BUCKET', photoBucket.bucketName);
    fn.addToRolePolicy(
      new PolicyStatement({
        actions: ['s3:ListBucket'],
        resources: [photoBucket.bucketArn],
        conditions: { StringLike: { 's3:prefix': 'photos/*' } },
      }),
    );
    fn.addToRolePolicy(
      new PolicyStatement({ actions: ['s3:DeleteObject'], resources: [photoBucket.arnForObjects('photos/*')] }),
    );
    new CfnOutput(this, 'PhotoBucketName', { value: photoBucket.bucketName });
    // ---- end Photos ----

    // ---------- Deploy the built web app + runtime config ----------
    const config = {
      region: this.region,
      userPoolId: userPool.userPoolId,
      userPoolClientId: client.userPoolClientId,
      apiUrl: api.apiEndpoint,
    };
    if (existsSync(join(appDist, 'index.html'))) {
      new BucketDeployment(this, 'DeploySite', {
        sources: [Source.asset(appDist, { exclude: ['config.json'] }), Source.jsonData('config.json', config)],
        destinationBucket: siteBucket,
        distribution,
        distributionPaths: ['/*'],
      });
    }

    new CfnOutput(this, 'SiteUrl', { value: siteUrl });
    new CfnOutput(this, 'ApiUrl', { value: api.apiEndpoint });
    new CfnOutput(this, 'UserPoolId', { value: userPool.userPoolId });
    new CfnOutput(this, 'UserPoolClientId', { value: client.userPoolClientId });
    new CfnOutput(this, 'TableName', { value: table.tableName });
    new CfnOutput(this, 'CoachRoute', { value: `POST ${api.apiEndpoint}/coach` });
  }
}
