# VYBE Sports (Good Vibes Sports Training)

Workout tracking app for iPhone and mobile web: strength, plyometric (15-week jump program) and basketball (camp routine) training, with a set-by-set wizard, rep-range weight recommendations, time per exercise, weekly goals, dated progress graphs and CSV export.

Live: https://dezxq17lmelb4.cloudfront.net (add to the iPhone home screen from Safari: Share > Add to Home Screen)

## Layout

- `app/` React + TypeScript (Vite) PWA
  - `src/engine/weightEngine.ts` rep-range rules from the videos (`transcripts/`): top of range or more = +5 lb, in range = stay, below = -5 lb; next workout starts at the last working weight; baseline jumps when far off
  - `src/engine/wizard.ts` queue, skip for now, do now, undo, time per exercise
  - `src/engine/session.ts` builds strength / jump / basketball workouts
  - `src/data/` exercise library + day plans, plyometric program chart, basketball routine
  - `src/store.ts` local-first storage with an outbox that syncs to the API
  - `src/aws/` Cognito sign-in (JSON API, no SDK) and API client
- `infra/` AWS CDK (TypeScript): Cognito user pool, HTTP API + Lambda (`lambda/api.ts`), DynamoDB table (pk `USER#<sub>`, sk `SESSION#…`, `JUMPHT#…`, `SETTINGS`, `PLANS`), S3 + CloudFront hosting

## Commands

```sh
cd app && npm install && npm test && npm run dev     # local dev (needs app/public/config.json, see below)
cd app && npm run build                               # build the site
cd infra && npm install && npm test
cd infra && npm run deploy                            # deploys with AWS profile DWilson19, us-east-1, uploads app/dist
python3 app/scripts/make_logo.py                      # regenerate logo + icons from videos/VYBE SPORTS purple athletic logo.png
```

`app/public/config.json` (gitignored) holds the stack outputs for local dev:
`{ "region", "userPoolId", "userPoolClientId", "apiUrl" }` from `infra/outputs.json`.
