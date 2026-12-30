# Implementation Plan: AI Training Guide

## Overview

Build the Guide in layers: shared types and sync first, then the pure engines (APFT scoring, the Planner and Program), then the two AWS services (AI_Service on Bedrock and the Photo_Service on S3), then the screens (Coach conversation, Fitness_Test, Check_In with photos, My Program, Today), and finally the checks and deploy. TypeScript for the App and the Lambdas, AWS CDK for the infrastructure, Capacitor for the camera. The existing workouts are not changed.

## Tasks

- [x] 1. Foundations
  - [x] 1.1 Types in `engine/coach/types.ts`, defaults, store fields and sync for `COACH#`, `PTTEST#`, `CHECKIN#` and `PHOTO#` records, server validation for the new keys, unit tests
    - _Requirements: 2.5, 12.1, 12.2, 12.3_

- [x] 2. Fitness test scoring
  - [x] 2.1 `data/apft.ts` Scoring_Tables for all age groups and both sexes (built from the published APFT standards and checked against the manual's DA Form 705 scans) and `engine/apft.ts` (`pushupPoints`, `situpPoints`, `runPoints`, `scoreTest`, run time helpers) with anchor-value unit tests
    - _Requirements: 7.5, 7.6, 7.11_
  - [x] 2.2 Write property test for APFT scoring
    - **Property 8: APFT scoring**
    - **Validates: Requirements 7.5, 7.6**

- [x] 3. Planner and Program
  - [x] 3.1 `engine/coach/rules.ts`: `allowedTypes`, `planWeek`, `violations`, `canMove`, with unit tests for each weekly count, exclusions and equipment swaps
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.11_
  - [x] 3.2 Write property tests for the weekly Planner
    - **Property 1: Week size and days**
    - **Property 2: Spacing rules always hold**
    - **Property 3: Exclusions and equipment are respected**
    - **Property 4: Deterministic and balanced**
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.8, 3.10, 3.11**
  - [x] 3.3 `engine/coach/program.ts`: `buildProgram` for 12 and 26 weeks with phases, test placement, taper week, pause and resume, focus lines, with unit tests
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9_
  - [x] 3.4 Write property test for the Program shape
    - **Property 5: Program shape**
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.5**
  - [x] 3.5 `engine/coach/adapt.ts`: `adjustProgram`, `todayItem`, `markDone`, `weekProgress`, `canMove`-based move, with unit tests
    - _Requirements: 5.1, 5.3, 5.5, 5.7, 5.8, 6.1, 6.2, 6.3, 6.4_
  - [x] 3.6 Write property tests for adjusting and today resolution
    - **Property 6: Adjusting is safe**
    - **Property 7: Today resolution**
    - **Validates: Requirements 5.1, 5.3, 5.5, 6.1, 6.2, 6.3**

- [x] 4. AWS services and client
  - [x] 4.1 CDK: `coach` Lambda, `POST /coach` route on the existing API with the Cognito authorizer, environment `COACH_MODEL_ID`, least-privilege Bedrock invoke permission, table access for the daily counter, 10-second timeout
    - _Requirements: 10.1, 10.7_
  - [x] 4.2 `infra/lambda/coach.ts`: `parse` and `explain` with the Bedrock Converse API, `validateIntake`, `guardExplanation`, the 20-per-day counter, 503 and 429 handling, no body logging; unit tests with mocked clients
    - _Requirements: 10.2, 10.3, 10.4, 10.5, 10.6_
  - [x] 4.3 CDK: private encrypted S3 photo bucket (block all public access, SSL only, CORS for the site, retain), `photos` Lambda and routes `POST /photos/upload-url`, `POST /photos/download-url`, `DELETE /photos` with the Cognito authorizer, bucket permissions limited to the `photos/` prefix, and the account deletion route also removing the user's prefix
    - _Requirements: 8.6, 8.8, 9.4_
  - [x] 4.4 `infra/lambda/photos.ts`: key rules, presigned URLs (5 and 15 minutes, content type and length limits), delete; unit tests including wrong prefix, `..`, wrong extension and oversize
    - _Requirements: 8.6, 8.8_
  - [x] 4.5 Client: `engine/coach/templates.ts` (explanations, `BANNED`, `guardExplanation`, `validateIntake`), `aws/coach.ts` (8-second timeout, fallback), `aws/photos.ts` and `engine/photos.ts` (resize, upload outbox, cached download links); unit tests
    - _Requirements: 8.4, 8.5, 10.2, 10.3, 10.5, 10.8, 11.2, 11.3_
  - [x] 4.6 Write property tests for the Guardrail, intake validation and photo keys
    - **Property 9: Guardrail output is always safe**
    - **Property 10: Parsed answers are always valid**
    - **Property 11: Photo links stay inside the caller's area**
    - **Validates: Requirements 10.4, 10.2, 2.2, 8.6, 8.8, 11.2, 11.3**

- [x] 5. Screens
  - [x] 5.1 Capacitor camera plugin (`@capacitor/camera`), `Info.plist` usage descriptions, web file-input fallback, sync to iOS
    - _Requirements: 8.3, 8.10_
  - [x] 5.2 `screens/CoachGuide.tsx`: the conversation for new users (all questions in order, quick answers, free text with AI parse and confirmation, resume, summary, "Start my program"), "Meet your coach" entries for existing users, reuse of the remaining Setup_Wizard steps, fit at both phone sizes
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 2.1, 2.2, 2.3, 2.4, 10.2, 11.1_
  - [x] 5.3 `screens/FitnessTest.tsx`: intro, push-up and sit-up events with tap counter and countdowns, rest timers, 2-mile run (GPS auto-stop or manual time), results with points, save the record, scheduling reminders, Lock Screen timer, info pop-ups with the manual's rules; practice tests from My Program
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 11.1, 11.5_
  - [x] 5.4 `screens/CheckIn.tsx` and `components/PhotoCompare.tsx`: weekly weigh-in, three photo slots with guidance, retake, offline queue, timeline and compare views, full-screen view with share, delete
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.7, 8.8, 8.9, 8.10, 11.1_
  - [x] 5.5 `screens/MyProgram.tsx`: weeks and phases, tests with comparison, weigh-in graph, photos, answers, pause and resume, move sheet, "Program complete" summary, CSV additions for tests and check-in weigh-ins
    - _Requirements: 4.6, 4.8, 4.9, 5.8, 9.1, 9.2, 9.3, 9.5_
  - [x] 5.6 `screens/Today.tsx` once per day on open, Home "Today's plan" card and "Meet your coach" card, wheel start at today's type, mark done on finish, due test and check-in banners, "This week" note; fit at both phone sizes
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 10.3_

- [x] 6. Final checkpoint
  - [x] 6.1 Type check, all tests, browser runs at 390×844 and 375×667, iOS build, deploy infra and web app, verify the AI_Service and Photo_Service on AWS, sync iOS, commit and push
    - _Requirements: 1.8, 5.6, 7.10, 12.4_

- [x] 7. Promise-free AI wording
  - [x] 7.1 Guardrail: outcome and purpose phrases in `coach-shared.ts` (app copy kept identical), stricter coach system prompt with allowed and forbidden example sentences, templates checked against the new rules, unit and property tests, deploy the coach Lambda and run a live check
    - _Requirements: 10.4, 10.4a, 11.2, 11.3_

- [x] 8. Launch for everyone and start sessions directly
  - [x] 8.1 One-time Coach launch for all users (`COACH_LAUNCH_VERSION`, `settings.coachLaunch`, skip users with an active Program, keep saved settings, mark seen on finish or close), with unit tests
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5_
  - [x] 8.2 Start the planned session directly from Today and the Home card: variants on every Planned_Workout, direct start for Yoga, Basketball, Calisthenics (with running drills), Run and speed runs, Strength and Plyometrics; unit tests and a browser check
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8_
  - [x] 8.3 Check, deploy, sync iOS, commit and push
    - _Requirements: 13.1, 14.1_

- [x] 9. Calisthenics drills follow the plan
  - [x] 9.1 `engine/coach/caliPlan.ts`: `planCaliDrills` (phase orders, goal-based Peak order, easy items, taper and test weeks, the Conditioning Drill 3 day block, running drills, rotation advanced only by finished items) and `caliPlanLabel`; `startTarget` returns the planned drills; App starts them directly; labels on Today, the Home card and My Program; `withRunDrills` rule removed from `rules.ts`; "Calisthenics · Easy" title; unit tests and a browser check at 390×844 and 375×667
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7, 15.8, 15.9, 15.10, 15.11, 15.12, 15.13_
  - [x] 9.2 Write property test for planned Calisthenics drills
    - **Property 12: Calisthenics drills follow the plan**
    - **Validates: Requirements 15.1, 15.2, 15.5, 15.6, 15.7, 15.8, 15.9**

- [x] 10. Remove outside names and ship
  - [x] 10.1 Rename "Military Movement Drill 1/2" to "Running Drill 1/2" with legacy group-name mapping for saved workouts; remove the FM 7-22 footers; reword the fitness test and Settings lines; rename the `apft` files, constant, type and script; clean comments and the YMCA note; add `brand.test.ts` scanning the App, Lambdas, CDK, web page, Info.plist and README
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 16.6_
  - [x] 10.2 Check, deploy, sync iOS, commit and push
    - _Requirements: 15.10, 16.1_

- [x] 11. Interval speed runs and a reliable photo test
  - [x] 11.1 `engine/intervals.ts` (`intervalPlanFor`, `defaultIntervalPlan`, `segments`, `positionAt`, `cuesFor`) with unit tests; `run/IntervalRun.tsx` with spoken and beep cues, large SPRINT and REST display, Pause, Skip part and End, GPS recording, Lock Screen timer and locked-screen cues, wall-clock persistence; saved `intervals` on the run; `startTarget` and App open it for the `speed` variant; Intervals on the Run start screen; browser check at 390x844 and 375x667
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7, 17.8, 17.9, 17.10, 17.11_
  - [x] 11.2 Write property test for interval plans and timing
    - **Property 13: Interval plans and timing**
    - **Validates: Requirements 17.2, 17.3, 17.8**
  - [x] 11.3 Fix `infra/lambda/photo-keys.property.test.ts` so it never throws on generated caller ids, keeping its checks; run the infra tests 20 times
    - _Requirements: 18.1, 18.2, 18.3_
  - [x] 11.4 Check, deploy, sync iOS, commit and push
    - _Requirements: 17.1, 18.3_

- [x] 12. Clear Coach questions
  - [x] 12.1 Coach `adjust` step: new message, two described choices, the fitness-test line, summary wording; `adjustProgram` moves missed tests even when `adjust` is off; unit tests and a browser check at 390x844 and 375x667
    - _Requirements: 19.1, 19.2, 19.3, 19.4, 19.5_
  - [x] 12.3 Coach length, readiness and basketball steps with the new wording; `level` drives Foundation run length, speed-run start week, Foundation yoga flows and the extra Foundation week; `canRun20` set from the Running answer and the run-20 question removed; `sport.learn`, Basketball only with a court and basketball interest, in-season limits; summary wording; unit tests and a browser check at 390x844 and 375x667
    - _Requirements: 20.1, 20.2, 20.3, 20.4, 20.5, 20.6, 20.7, 20.8, 20.9, 20.10, 20.11, 20.12_
  - [x] 12.2 Check, deploy, sync iOS, commit and push
    - _Requirements: 19.1, 20.1_

- [x] 13. Only questions that change the plan
  - [x] 13.1 Remove the yoga-day step and the Skip movements list (saved values kept); one leave-out list of all six types; Coach goal sets the Strength goal when it is clearly strength or muscle; one "Gym with weights and machines" equipment choice; habit goal label, length note and summary; unit tests and a browser check at 390x844 and 375x667
    - _Requirements: 21.1, 21.2, 21.3, 21.4, 21.5, 21.6, 21.7_
  - [x] 13.2 Check, deploy, sync iOS, update the Documents copy, commit and push
    - _Requirements: 21.1_

- [x] 14. Coach introduction and workout reminders
  - [x] 14.1 Coach welcome screen with the four steps, privacy and skip lines, one button, existing-user greeting; fits at 390x844 and 375x667; unit tests and a browser check
    - _Requirements: 22.1, 22.2, 22.3, 22.4, 22.5_
  - [x] 14.2 `engine/workoutReminders.ts` (pure): reminder list for the next 14 days from the Program or the training days, per-day times, session text, check-in and test wording, cancel when done, paused and finished Programs; Coach reminder step; Settings Workout reminders section; scheduling with local notifications, permission flow, tap opens Today; synced settings; unit tests and a browser check
    - _Requirements: 23.1, 23.2, 23.3, 23.4, 23.5, 23.6, 23.7, 23.8, 23.9, 23.10, 23.11, 23.12_
  - [x] 14.3 Write property test for workout reminders
    - **Property 14: Workout reminders match the plan**
    - **Validates: Requirements 23.3, 23.4, 23.5, 23.6**
  - [x] 14.4 Check, deploy, sync iOS, update the Documents copy, commit and push
    - _Requirements: 22.1, 23.1_

- [x] 15. Pause at any time
  - [x] 15.1 Session pause state in the engine (paused time excluded from active time), always-visible Pause button and Paused panel in the guided workout screens and the Yoga player, all clocks and the voice stop, break notification cancelled and rescheduled, Lock Screen shows Paused, survives reopening; "Ready for the stretches?" screen after the warm-up run; unit tests and a browser check at 390x844 and 375x667
    - _Requirements: 24.1, 24.2, 24.3, 24.4, 24.5, 24.6, 24.7, 24.8_
  - [x] 15.2 Check, deploy, sync iOS, update the Documents copy, commit and push
    - _Requirements: 24.1_

## Notes

- Property tests use fast-check with at least 100 runs, tagged `// Feature: ai-training-guide, Property N`.
- Bedrock needs model access enabled once in the AWS console; until then the AI_Service returns 503 and the App uses templates, so every feature still works.
- Camera, photo library, the GPS test run, voice and the Lock Screen timer need a manual check on a device.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["2.1", "3.1", "4.1", "4.3"] },
    { "id": 2, "tasks": ["2.2", "3.2", "3.3", "4.2", "4.4"] },
    { "id": 3, "tasks": ["3.4", "3.5", "4.5"] },
    { "id": 4, "tasks": ["3.6", "4.6", "5.1"] },
    { "id": 5, "tasks": ["5.2"] },
    { "id": 6, "tasks": ["5.3", "5.4"] },
    { "id": 7, "tasks": ["5.5"] },
    { "id": 8, "tasks": ["5.6"] },
    { "id": 9, "tasks": ["6.1"] },
    { "id": 10, "tasks": ["7.1"] },
    { "id": 11, "tasks": ["8.1"] },
    { "id": 12, "tasks": ["8.2"] },
    { "id": 13, "tasks": ["8.3"] },
    { "id": 14, "tasks": ["9.1"] },
    { "id": 15, "tasks": ["9.2", "10.1"] },
    { "id": 16, "tasks": ["10.2"] },
    { "id": 17, "tasks": ["11.1", "11.3"] },
    { "id": 18, "tasks": ["11.2"] },
    { "id": 19, "tasks": ["11.4"] },
    { "id": 20, "tasks": ["12.1"] },
    { "id": 21, "tasks": ["12.3"] },
    { "id": 22, "tasks": ["12.2"] },
    { "id": 23, "tasks": ["13.1"] },
    { "id": 24, "tasks": ["13.2"] },
    { "id": 25, "tasks": ["14.1"] },
    { "id": 26, "tasks": ["14.2"] },
    { "id": 27, "tasks": ["14.3"] },
    { "id": 28, "tasks": ["14.4"] },
    { "id": 29, "tasks": ["15.1"] },
    { "id": 30, "tasks": ["15.2"] }
  ]
}
```
