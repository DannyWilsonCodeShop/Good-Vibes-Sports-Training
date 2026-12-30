# Design Document

## Overview

The Guide has four parts:
1. The **Coach**, a conversational start that gathers answers and starting stats.
2. The **Planner**, pure TypeScript in the App, which builds a 12-week or 26-week Program of weekly Plans from the Coach_Profile, adjusts it, and finds today's workout.
3. The **Fitness_Test** and **Check_In** features, which record APFT results with points, weekly weigh-ins and weekly photos.
4. Two small AWS services: the **AI_Service** (Lambda calling Amazon Bedrock) and the **Photo_Service** (Lambda plus a private S3 bucket).

Key decisions:
- Rules decide the schedule; the AI only parses free text and writes short explanations. Plans are testable, predictable and work offline.
- All AI text passes a Guardrail and falls back to fixed templates, so a Bedrock failure never blocks the Coach.
- The AI never receives photos, weights, names or test results.
- Photos live only in a private S3 bucket under the user's own prefix and are reached with short-lived presigned links created by the Photo_Service after the Cognito check.
- Test points come from a Scoring_Table data file built from the published APFT standards (the manual's DA Form 705 pages are scanned images, so the values are taken from the published standards and checked against those scans).
- No workout content changes. The Planner picks a type, a variant and a day; the start screens work as they do today.

## Architecture

```mermaid
flowchart LR
  C[Coach screens] --> P[Coach_Profile]
  P --> R[Planner: buildProgram / planWeek]
  H[History] --> R
  R --> PR[Program: 12 or 26 weekly Plans]
  PR --> T[Today screen, Today's plan card, wheel start]
  PR --> M[My Program screen]
  C -- free text --> API[API: POST /coach]
  API --> L[AI_Service Lambda] --> B[Amazon Bedrock]
  L --> G[Guardrail]
  FT[Fitness_Test screens] --> S[APFT scoring tables] --> REC[PTTEST records]
  CI[Check_In: weigh-in + photos] --> BW[BODYWT records]
  CI --> PH[Photo capture + resize]
  PH --> API2[API: POST /photos] --> PL[Photo_Service Lambda] --> S3[(Private S3 bucket)]
  REC --> M
  BW --> M
  S3 --> M
```

## Components and Interfaces

### Types (`app/src/engine/coach/types.ts`)
```ts
type Goal = 'strength' | 'muscle' | 'run' | 'sport' | 'general' | 'mobility' | 'habit';
type Level = 'new' | 'some' | 'experienced';
type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;               // 0 = Monday
type PlanType = TrainingType;                            // strength | jump | calisthenics | yoga | hoops | run
type AgeGroup = '17-21' | '22-26' | '27-31' | '32-36' | '37-41' | '42-46' | '47-51' | '52-56' | '57-61' | '62+';
type ScoreSex = 'male' | 'female';
interface CoachProfile {
  v: 1; perWeek: number; goals: Goal[];
  level: { lifting: Level; running: Level; yoga: Level };
  days: Weekday[]; backToBack: boolean; minutes: 30 | 45 | 60 | 90;
  equipment: { gym: boolean; dumbbells: boolean; court: boolean; route: boolean; mat: boolean };
  sport: { basketball: boolean; inSeason: boolean };
  avoid: PlanType[]; skip: ('jumping' | 'floor' | 'running' | 'lifting')[];
  canRun20: boolean; yogaDay: boolean; adjust: boolean;
  scoring: { ageGroup: AgeGroup; sex: ScoreSex } | null;   // null = skip scoring
  note?: string;                                           // max 500
  step?: string;                                           // Coach resume point
  updatedAt: string;
}
type Phase = 'foundation' | 'build' | 'peak' | 'taper' | 'test';
interface PlannedWorkout { id: string; day: Weekday; kind: 'workout' | 'test' | 'checkin'; type?: PlanType; intensity: 'hard' | 'moderate' | 'easy'; minutes: number; variant?: 'short' | 'full' | 'drills' | 'open' | 'speed' | 'pre' | 'mid' | 'post'; done?: string; moved?: boolean }
interface ProgramWeek { programId: string; n: number; weekStart: string; phase: Phase; focus: string; items: PlannedWorkout[]; notes: string[]; explanation?: string }
interface Program { id: string; weeks: 12 | 26; startDate: string; firstWeekStart: string; status: 'active' | 'paused' | 'complete'; pausedAt?: string; testChoice: 'before' | 'week1'; createdAt: string; explanation?: string }
```
Defaults (`defaultProfile()`) for skipped answers: `perWeek` from the weekly goal, goals `['general']`, levels `'some'`, all days, `backToBack: true`, 45 minutes, gym and dumbbells off, court and route off, mat on, no sport, empty `avoid` and `skip`, `canRun20: false`, `yogaDay: true`, `adjust: true`, `scoring: null`.

### Planner (`app/src/engine/coach/rules.ts`, `program.ts`, `adapt.ts`; pure)
- `allowedTypes(profile)` removes avoided types, types excluded by `skip` (jumping removes Plyometrics, floor removes Yoga, running removes Run, lifting removes Strength) and types lacking equipment; Strength is replaced by Calisthenics when there is no gym and no dumbbells.
- `planWeek(profile, history, weekStart, opts): ProgramWeek` as in Requirement 3: `n = min(perWeek, availableDays)`, baseline mixes for each n (1: strength or run by goal; 2: strength + run or calisthenics; 3: strength, run, yoga; 4: strength, run, strength, calisthenics or yoga; 5: strength, run, calisthenics or plyometrics, strength, yoga; 6: adds basketball or a second run; 7: adds an easy day), re-scored by goal weights and phase weights, then placed on available days by a deterministic backtracking search that enforces the constraints below, relaxing only the back-to-back preference and the easy-day minimum, never the hard constraints. `opts` carries the phase, whether it is a taper week, and the test items to place first.
  - **C1** no Strength on consecutive days; **C2** no Plyometrics on consecutive days or next to Basketball; **C3** at most two Hard_Types in a row; **C4** with `perWeek ≥ 5` at least one easy item; **C5** no Hard_Type on or the day before a test day.
  - `violations(week): string[]` exposes every broken rule; `canMove(week, itemId, toDay)`.
- `buildProgram(profile, history, startDate, weeks): { program, weeks: ProgramWeek[] }`:
  - Week numbering and dates: with `testChoice === 'before'` the pre-test is on the first available day on or after `startDate`, and week 1 is the first Monday strictly after that day (so there is a short "week 0" holding only the pre-test). With `testChoice === 'week1'` week 1 is the first Monday on or after `startDate` and the pre-test is on its first available day, before any Hard_Type. The post-test is on the last available day of the last week.
  - Phase split for 12 weeks: Foundation 1 to 4, Build 5 to 8, Peak 9 to 10, taper 11, post-test week 12; for 26 weeks: Foundation 1 to 8, Build 9 to 17, Peak 18 to 24, taper 25, post-test week 26; mid-test in week 13 (26-week only). The taper week uses `ceil(perWeek / 2)`.
  - Phase effects (selected through `opts.phase`): Foundation lowers Hard_Type counts and uses calisthenics drills and easy runs; Build adds the speed-running variant once a week on a Run day (when the user can run 20 minutes) and the running drills as a Calisthenics add-on on Run weeks; Peak weights the user's goal types; the Calisthenics rep target in the plan notes rises from 5 (Foundation) to 8 (Build) to 10 (Peak). Rep targets are shown as notes only; they do not change the workout.
  - `focus` lines are fixed templates per phase and goal.
- `adjustProgram(program, weeks, profile, sessions, today): { weeks, changes }` as in Requirement 6, working on the current week, except that a missed test with no legal day left this week is carried to the first legal day of the next Program week (making room by moving or dropping one workout there); if there is no next week (the last week), the test is placed on `today` with a note "Your fitness test is due; take it when you're ready", which is the only case where a test may share a day with a workout already finished that day; `pauseProgram` and `resumeProgram` shift the remaining weeks by the paused whole weeks.
- `todayItem(program, weeks, sessions, today): { week, item } | null` returns the first undone item whose day is today.
- `markDone(week, session)`, `weekProgress(week, sessions)`.

### APFT scoring (`app/src/data/apft.ts`, `app/src/engine/apft.ts`, pure)
- `data/apft.ts`: for each `AgeGroup` and `ScoreSex`, three tables: `pushups: Record<number, number>` (reps → points, with the minimum reps for 60 and the maximum reps for 100 per group), `situps` the same, and `run: { seconds: number; points: number }[]` (a 2-mile time → points, with the slowest time for 60 and the fastest for 100 per group). Points 0 below the minimum. The tables are generated from the published standards (the standard APFT score sheets, which are the same figures printed on DA Form 705; TC 3-22.20) with a one-time script and checked by unit tests against the printed anchor values and against the manual's scanned pages, which the build agent reads.
- `engine/apft.ts`: `pushupPoints(reps, ageGroup, sex)`, `situpPoints(...)`, `runPoints(seconds, ageGroup, sex)`, `scoreTest(raw, scoring): { pushups, situps, run, total, eventsAt60: boolean[3], totalAt180: boolean } | null` (null when `scoring` is null), `formatRun(seconds)`, `parseRun('mm:ss')`.
- Events never extrapolate: reps above the table maximum score 100; run times faster than the table maximum score 100; slower than the minimum score 0.

### Fitness_Test flow (`app/src/screens/FitnessTest.tsx`)
- Steps: Intro (rules, kind, scoring line) → Push-up event → rest → Sit-up event → rest → 2-mile run → Results. Each event has a 10-second get-ready, a 2:00 countdown with a large tap counter and Undo, spoken time calls (1:00, 0:30, last ten seconds), and a confirm/correct screen. Rest is a 10:00 countdown with "Start now". The 2-mile run uses the existing run recorder with a 2-mile target and auto stop, or manual `mm:ss`. State is saved in the active session so a reload resumes.
- Saved record `PTTEST#<date>#<id>`: `{ id, date, kind: 'pre'|'mid'|'post'|'practice', raw: { pushups, situps, runSeconds, runSource: 'gps'|'manual' }, scoring: {ageGroup, sex} | null, points: { pushups, situps, run, total } | null, programId?: string }`.
- The Live Activity shows the event and countdown on the Lock Screen.

### Check_In and photos
- `screens/CheckIn.tsx`: weigh-in (existing `BodyWeightSheet` logic and `BODYWT#` record) and three photo slots (front, side, back) with the guidance text; each slot offers Camera and Library (`@capacitor/camera` on iPhone, `<input type="file" accept="image/*" capture>` on web), retake and delete; Skip. The week's Check_In record `CHECKIN#<weekStart>` stores `{ weekStart, kind: 'start'|'weekly'|'end', bodyWeightId?, photoIds: string[], doneAt }`.
- `engine/photos.ts`: `resizeToJpeg(file, 1280, 0.8)` using canvas, `photoKey(sub, id)` = `photos/<sub>/<id>.jpg`.
- `aws/photos.ts`: `requestUpload(meta)` → presigned PUT, `putPhoto(blob)`, `requestDownload(key)` → presigned GET (cached in memory for 10 minutes), `deletePhoto(key)`; an offline outbox reuses the existing sync queue pattern: a local blob store (IndexedDB) holds pending uploads.
- Photo record `PHOTO#<date>#<id>`: `{ id, date, angle: 'front'|'side'|'back', kind: 'start'|'weekly'|'end', key, bytes, w, h, weekStart }`.
- **Photo_Service (`infra/lambda/photos.ts`)**, routes behind the Cognito authorizer: `POST /photos/upload-url {id, bytes}` (validates id is a UUID, bytes ≤ 2 MB, builds the key from the caller's `sub`, returns a presigned PUT valid 5 minutes with `Content-Type: image/jpeg` and the exact content length), `POST /photos/download-url {key}` (the key must be under the caller's prefix; presigned GET valid 15 minutes), `DELETE /photos {key}` (same check). The bucket: private, `BlockPublicAccess.BLOCK_ALL`, S3-managed encryption, SSL enforced, CORS allowing PUT and GET from the site origin only, no lifecycle deletion, removal policy RETAIN. Account deletion (existing Lambda route) also deletes the user's prefix.
- Camera permissions: `NSCameraUsageDescription` and `NSPhotoLibraryUsageDescription` in `Info.plist` with plain-language reasons.

### AI_Service (`infra/lambda/coach.ts`)
- `POST /coach` on the existing HTTP API with the existing Cognito JWT authorizer. Body `{ action: 'parse', text }` or `{ action: 'explain', facts, kind: 'program' | 'week' }`.
- Bedrock Converse API (`@aws-sdk/client-bedrock-runtime`), model id from `COACH_MODEL_ID` (an Anthropic Claude Haiku inference profile available in the account), temperature 0.2, max tokens 300, an 8-second timeout; a system prompt limits scope to scheduling and movement, forbids health, diet and body talk and promises, and requires JSON (parse) or plain text of at most 80 words using only the supplied facts (explain).
- `parse` output goes through `validateIntake`; `explain` output goes through `guardExplanation`.
- Daily limit: an atomic counter item `COACHUSE#<yyyy-mm-dd>` per user with a TTL, limit 20; over the limit returns 429. Nothing from the request body is logged.
- IAM: `bedrock:InvokeModel` on the specific model or inference-profile ARN only, plus table access for the counter. If Bedrock model access is not enabled in the account, the Lambda returns 503 and the App uses templates.

### Templates and Guardrail (`app/src/engine/coach/templates.ts`, shared with the Lambda)
- `explainProgramTemplate(program, weeks, profile)`, `explainWeekTemplate(week, profile)`: at most 80 words, facts only.
- `BANNED`: health claim, diet, weight, body, medical and promise terms (health, healthy, heal, cure, treat, injury, pain, disease, medical, doctor, diet, calorie, lose weight, weight loss, fat, burn, body, physique, guarantee, results, will help you, prevent).
- `guardExplanation(text, facts, fallback)` returns `text` only if it is at most 80 words, has no banned term and every number in it appears in the facts; otherwise `fallback`.
- `validateIntake(raw: unknown): Partial<CoachProfile>` accepts only allowed enum values, trims and truncates the note, never throws.

### Screens
- `screens/CoachGuide.tsx`: the conversation; one step component per question, a coach avatar and message, quick-answer chips, Back and Skip, progress dots, resume from `profile.step`, the free-text step with confirmation, the summary and "Start my program"; after it the remaining Setup_Wizard steps (voice, beeps, Health, Spotify) are reused as steps.
- `screens/Today.tsx`: shown once per calendar day on app open when a Program is active (flag in local storage by date), per Requirement 5.
- `screens/MyProgram.tsx`: sections per Requirement 9, plus a week list with a move sheet, pause and resume.
- `screens/FitnessTest.tsx`, `screens/CheckIn.tsx`, `components/PhotoCompare.tsx`, `components/TodayPlan.tsx`.
- Home: the wheel's initial index and the dashboard card per Requirement 5; "Meet your coach" card for users without a Program; entries in Settings.

## Data Models

- `COACH#PROFILE`: the `CoachProfile` (4 KB limit).
- `COACH#PROGRAM`: the `Program`; `COACH#WEEK#<programId>#<NN>`: one `ProgramWeek` per week (4 KB each).
- `PTTEST#<date>#<id>`, `CHECKIN#<weekStart>`, `PHOTO#<date>#<id>`: as above (2 KB each). Body weights reuse `BODYWT#`.
- `COACHUSE#<yyyy-mm-dd>`: server-only counter.
- Photo files: S3 `photos/<sub>/<id>.jpg`.
- Server validation (`infra/lambda/validate.ts`) accepts these prefixes, requires objects within their limits, and rejects other shapes.

## Error Handling

- Bedrock errors, no model access, timeout or invalid JSON: status code returned, the App uses templates and manual answers.
- Over the daily AI limit (429): "AI help is paused for today"; the Coach continues.
- Guardrail rejection: the template text is used silently.
- Upload failure or offline: the photo stays in the local store and retries; the Check_In shows "Will upload when online".
- Camera or library permission denied: the slot explains how to enable it and Skip still works.
- No available days: the Coach blocks "Build my program" with a message.
- Conflicting answers (for example "never run" with a run goal): the Planner follows the avoid list and adds a note.
- Missing scoring: tests record raw results without points.

## Testing Strategy

- **Unit tests (Vitest):** defaults; `allowedTypes`; baseline mixes for each `perWeek` 1 to 7; each exclusion; equipment swaps; program phase boundaries for 12 and 26 weeks; test placement; `todayItem` examples; APFT anchor values for several age groups and both sexes (max, 60-point minimum, below minimum); the explanation templates; the Guardrail on example texts; `validateIntake`; the Lambdas with mocked Bedrock, S3 and DynamoDB clients (success, timeout, bad JSON, banned text, 429, wrong-prefix key, oversize upload).
- **Property-based tests (fast-check, at least 100 runs, one per property below).**
- **Browser tests (Playwright, mocked API):** the Coach conversation start to finish at both phone sizes, resume mid-way, Today screen, a full practice test with fast-forwarded time, a Check_In with mocked photos, My Program, Home card and wheel start, fit at 390×844 and 375×667.
- **AWS checks after deploy:** one authenticated call to the AI_Service (success or 503 fallback), one presigned upload and download round trip, and the account deletion path.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system: a formal statement about what the system should do.*

### Property 1: Week size and days
*For any* valid Coach_Profile and week, `planWeek` returns exactly `min(perWeek, availableDays)` workout items (fewer only when excluded types leave no valid placement, with a note), each on a different available day.
**Validates: Requirements 3.1, 3.2**

### Property 2: Spacing rules always hold
*For any* valid Coach_Profile and history, `violations(week)` is empty: no Strength on consecutive days, no Plyometrics on consecutive days or next to Basketball, at most two Hard_Types in a row, and no Hard_Type on or the day before a test day.
**Validates: Requirements 3.4, 3.5, 3.8**

### Property 3: Exclusions and equipment are respected
*For any* valid Coach_Profile, no planned workout has an avoided type, a type excluded by `skip`, or a type whose equipment is missing, and Strength becomes Calisthenics exactly when there is no gym and no dumbbells.
**Validates: Requirements 3.3**

### Property 4: Deterministic and balanced
*For any* valid Coach_Profile with no exclusions and `perWeek ≥ 4`, `planWeek` called twice returns equal weeks, and the week has at least two strength-and-mobility and at least two endurance-and-mobility workouts.
**Validates: Requirements 3.6, 3.10, 3.11**

### Property 5: Program shape
*For any* valid Coach_Profile, start date and length of 12 or 26 weeks, `buildProgram` returns exactly that many consecutive weeks starting on a Monday on or after the start date, a pre-test and a post-test (and a mid-test only for 26 weeks), phases in the order foundation, build, peak, taper, test, and every week with no violations.
**Validates: Requirements 4.1, 4.2, 4.3, 4.5**

### Property 6: Adjusting is safe
*For any* program, finished sessions and `today`, `adjustProgram` leaves no undone workout or test dated before `today`, keeps every moved item on an available free day with no new violations, never exceeds `perWeek` counting finished workouts, never drops a test (a missed test is either in the current week on or after `today`, or carried to the next Program week, and only the next week may change, only by receiving that test and moving or dropping one workout for it; in the last week with no legal day the test is placed on `today` and may share the day with a finished workout), and returns the weeks unchanged when `adjust` is off.
**Validates: Requirements 6.1, 6.2, 6.3**

### Property 7: Today resolution
*For any* program, history and date, `todayItem` returns an undone item scheduled on that date or `null`, never an item on another date, and returns `null` for dates outside the program.
**Validates: Requirements 5.1, 5.3, 5.5**

### Property 8: APFT scoring
*For any* age group and sex, points are between 0 and 100 for each event; more repetitions never score fewer points; a faster run time never scores fewer points; the total equals the sum of the three events; and `scoreTest` returns `null` when scoring is skipped.
**Validates: Requirements 7.5, 7.6**

### Property 9: Guardrail output is always safe
*For any* text, facts and fallback, `guardExplanation` returns a string of at most 80 words with no banned term and only numbers present in the facts, and never throws.
**Validates: Requirements 10.4, 11.2, 11.3**

### Property 10: Parsed answers are always valid
*For any* JSON-like value, `validateIntake` returns an object whose fields are within the allowed values and ranges (or an empty object), never throws, and never returns a note longer than 500 characters.
**Validates: Requirements 10.2, 2.2**

### Property 11: Photo links stay inside the caller's area
*For any* caller id and any requested key, the Photo_Service issues an upload, download or delete link only when the key equals `photos/<caller id>/<uuid>.jpg`, and rejects every other key, including keys with `..`, other prefixes and other extensions.
**Validates: Requirements 8.6, 8.8**
