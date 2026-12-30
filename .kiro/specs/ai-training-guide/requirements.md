# Requirements Document

## Introduction

The AI Training Guide is a coach that runs a user's whole program. It greets the user at the start of the App, walks them through gathering their information and starting stats, builds a 3-month or 6-month plan from the App's existing workouts, and opens the next workout automatically each day. The program starts with a fitness test (the Army Physical Fitness Test in FM 7-22, Appendix A: push-ups, sit-ups and a 2-mile run), keeps weekly weigh-ins and weekly progress photos, and ends with the same test, so the user can compare the start and the end. Everything is recorded.

A rules engine (the Planner) builds and adjusts every plan, so the same answers always give the same plan and the plan works offline. An AI model on Amazon Bedrock, behind the App's own AWS API, only turns free-text answers into structured answers and writes short explanations. Photos are stored in a private bucket in the user's own area on AWS and are never sent to the AI.

The App is a progress-tracking tool. All guide wording is about scheduling, movement and recorded numbers only, with no health, medical or fitness advice, no body commentary and no promised results.

## Glossary

- **App**: The VYBE Sports app (iPhone via Capacitor, and mobile web).
- **Coach**: The conversational start of the App, in which the Guide asks questions one at a time.
- **Guide**: The AI Training Guide feature as a whole.
- **Coach_Profile**: The user's saved answers and starting stats.
- **Program**: A 12-week (3 month) or 26-week (6 month) schedule of weekly Plans with a start date, a pre-test and a post-test.
- **Plan**: One week (Monday to Sunday) of Planned_Workouts inside a Program.
- **Planner**: The deterministic rules engine in the App that builds and adjusts Programs and Plans.
- **Planned_Workout**: One workout slot: a training type, an intensity and an estimated length.
- **Weekly_Goal**: The number of workouts per week (1 to 7).
- **Fitness_Test**: The APFT as written in FM 7-22, Appendix A: push-ups in 2 minutes, sit-ups in 2 minutes and a 2-mile run, in that order.
- **Scoring_Table**: The point table for each event by age group and sex (the APFT standards, as on DA Form 705).
- **Check_In**: A weekly record of a weigh-in and up to three photos (front, side, back).
- **AI_Service**: The AWS Lambda function behind the App's API that calls Amazon Bedrock.
- **Photo_Service**: The AWS Lambda function and private S3 bucket that store progress photos.
- **Hard_Type**: Strength, Plyometrics and Basketball.
- **Interval_Run**: A run of timed sprint and rest repeats between an easy warm-up and cool-down, with spoken cues.
- **Guardrail**: The check that rejects AI text containing health claims, advice, promises or unsupported numbers, and replaces it with fixed template text.

## Requirements

### Requirement 1: The Coach start

**User Story:** As a new user, I want a friendly guide to walk me through getting set up, so that the App is ready with my goals and stats.

#### Acceptance Criteria

1. WHEN a new user signs in for the first time, THE App SHALL start the Coach before Home, in place of the Setup_Wizard, and SHALL show it as a conversation: a coach message at the top of each screen and one question below it, with quick-answer buttons where the answers are choices.
2. THE Coach SHALL gather, in this order: first name, units, body weight (optional), age group and sex for test scoring (optional, with a one-line reason), goals and the Requirement 2 questions, the Weekly_Goal, the Program length (3 months or 6 months) and start date, scheduling of the pre-test, starting photos (optional), and then the remaining settings the Setup_Wizard covered (coach voice, beeps, Apple Health, Spotify).
3. THE Coach SHALL ask for age group and sex only to pick the Scoring_Table, SHALL say so, SHALL offer "Skip scoring" (the test then records raw results without points), and SHALL store only the age group and the sex used for scoring, not a birth date.
4. THE Coach SHALL NOT ask for medical conditions or injuries.
5. THE Coach SHALL save each answer when it is given, so closing the App mid-way resumes at the first unanswered question.
6. THE Coach SHALL end with a summary of the user's answers and their Program, and a "Start my program" button.
7. EXISTING users SHALL NOT be forced through the Coach; THE App SHALL offer "Meet your coach" on Home and in Settings, and THE existing data SHALL be kept.
8. EACH Coach screen SHALL fit on one phone screen at 390×844 and 375×667 without scrolling, with Back and Skip.

### Requirement 2: Intake questions

**User Story:** As a user, I want to answer a few simple questions about my goals and situation, so that the plan fits me.

#### Acceptance Criteria

1. THE Coach SHALL ask: up to two goals (get stronger, build muscle, run farther or faster, jump higher or play basketball, general fitness, mobility and balance, build a consistent habit); experience for lifting, running and yoga (new, some, experienced); which days of the week are available and whether back-to-back days are fine; session length (30, 45, 60 or 90 minutes); equipment and places available (gym with a barbell, dumbbells, bodyweight only, a basketball court, a running route, a yoga mat); basketball or another sport and whether it is in season; types to never suggest; movements to skip (jumping, floor work, running, lifting); whether the user can run 20 minutes without stopping; whether to include a weekly yoga or stretch day; and whether the plan should adjust when days are missed.
2. THE Coach SHALL offer one optional free-text box, "Anything else we should know?", of up to 500 characters.
3. WHEN a question is skipped, THE Coach SHALL use a documented default for it.
4. THE user SHALL be able to review and change any answer later from Settings, and WHEN an answer changes, THE Planner SHALL rebuild the weeks that have not started.
5. THE Coach SHALL save the Coach_Profile with the user's other data so that it syncs across devices, and THE user SHALL be able to delete it.

### Requirement 3: Plan rules for a week

**User Story:** As a user, I want a sensible mix of workouts across each week, so that I train what I want and still recover.

#### Acceptance Criteria

1. THE Planner SHALL schedule exactly as many Planned_Workouts in a week as the Weekly_Goal, at most one per day, only on available days, except in the cases of Criteria 2 and 8.
2. IF the Weekly_Goal is larger than the number of available days, THEN THE Planner SHALL schedule one per available day and SHALL tell the user how many were scheduled and why.
3. THE Planner SHALL NOT schedule a type the user chose to never suggest, a type excluded by a skipped movement, or a type that needs equipment or a place the user does not have (Strength needs a gym or dumbbells, Basketball needs a court, Run needs a running route, Yoga needs a mat), and WHEN Strength is not possible, SHALL use Calisthenics in its place.
4. THE Planner SHALL NOT schedule Strength on consecutive days, Plyometrics on consecutive days, or Plyometrics next to Basketball.
5. THE Planner SHALL NOT schedule more than two Hard_Types on consecutive days, and WHEN the Weekly_Goal is 5 or more, SHALL include at least one easy session (the short Yoga flow or a Recovery-style Calisthenics day).
6. WHEN the Weekly_Goal is 4 or more and no types are excluded, THE Planner SHALL schedule at least two strength-and-mobility workouts (Strength or Calisthenics) and at least two endurance-and-mobility workouts (Run, Calisthenics, Basketball or Yoga).
7. THE Planner SHALL weight the mix toward the user's goals: strength and muscle goals add Strength; a run goal adds Run; a jump or basketball goal adds Plyometrics and Basketball; mobility adds Yoga and Calisthenics; general fitness balances all types; a habit goal prefers shorter sessions and easy types.
8. WHEN a week contains a Fitness_Test, THE Planner SHALL schedule the test on its own day and SHALL NOT schedule a Hard_Type on the day before it or on the same day.
9. THE Planner SHALL choose session lengths that fit the user's chosen session length.
10. FOR the same Coach_Profile, history and week, THE Planner SHALL always return the same Plan, and SHALL work without a network connection.
11. THE Planner SHALL NOT change any workout's content, exercises, weights or timing; it only chooses the type, the variant and the day.

### Requirement 4: The 3-month and 6-month Program

**User Story:** As a user, I want a full program laid out week by week, so that I can see where I'm headed.

#### Acceptance Criteria

1. THE Planner SHALL build a Program of exactly 12 weeks (3 months) or 26 weeks (6 months) from the chosen start date, where week 1 starts on the Monday on or after the start date.
2. THE Program SHALL have a pre-test in the week before week 1 or in week 1 (the user's choice in the Coach), a post-test in the last week, and for a 26-week Program an optional mid-test in week 13.
3. THE Program SHALL have three phases with names and focus lines: Foundation (about the first third), Build (about the middle third) and Peak (the rest before the last week), and the week before the post-test SHALL be a lighter week (at most half the Weekly_Goal rounded up, with no Hard_Type on its last two days).
4. THE phases SHALL change the weekly mix as follows: Foundation favors movement preparation, Calisthenics drills at 5 repetitions and easy running; Build adds Strength days, running drills and one speed-running day a week; Peak keeps the Build mix with higher repetitions in Calisthenics (up to 10) and the user's goal types weighted more.
5. EVERY week of the Program SHALL satisfy Requirement 3.
6. THE Program SHALL show each week's number, dates, phase, focus line and Planned_Workouts.
7. THE Planner SHALL build all weeks when the Program starts and SHALL store each week as its own record.
8. THE user SHALL be able to pause the Program (for travel or illness) and resume it, and WHEN resumed, THE Planner SHALL shift the remaining weeks and the post-test date.
9. WHEN the Program ends, THE App SHALL show a "Program complete" summary with the pre-test and post-test results side by side, the weigh-ins, the start and end photos, and the number of workouts finished, and SHALL offer to build a new Program.

### Requirement 5: Today's workout opens automatically

**User Story:** As a user, I want the App to open to today's workout, so that I don't have to decide what to do.

#### Acceptance Criteria

1. WHEN the user opens the App or signs in on a day with an active Program for the first time that day, THE App SHALL show a "Today" screen with a greeting, the week and phase, today's Planned_Workout (type, name, estimated minutes) and a Start button that opens that type's start screen.
2. THE Today screen SHALL offer "Not today" (the user goes to Home and the Planned_Workout stays on the Plan) and "Choose something else" (the user goes to Home).
3. WHEN today has no Planned_Workout, THE Today screen SHALL say it is a rest day and offer an optional easy workout (short Yoga flow), the weekly Check_In when it is due, or Home.
4. WHEN a Fitness_Test or a Check_In is due today, THE Today screen SHALL show it first.
5. WHEN today's Planned_Workout was already finished, THE Today screen SHALL be skipped and Home SHALL show tomorrow's.
6. WHEN a Program exists, THE Home wheel SHALL start on today's planned type, THE dashboard SHALL show a "Today's plan" card in place of the "Last workout" card while today's Planned_Workout is not done, and THE card SHALL fit on one phone screen at 390×844 and 375×667.
7. WHEN the user finishes a workout of the planned type on a planned day, THE App SHALL mark that Planned_Workout done, and WHEN the user finishes an unplanned workout, THE App SHALL count it toward the week without marking any Planned_Workout done.
8. THE user SHALL be able to move a Planned_Workout to another available day or mark a day as rest, and THE Planner SHALL reject moves that break Requirement 3 and say which rule.

### Requirement 6: Adjusting the Program

**User Story:** As a user, I want the plan to adjust when I miss a day, so that I don't have to rebuild it.

#### Acceptance Criteria

1. WHEN adjusting is on and a Planned_Workout's day has passed undone, THE Planner SHALL move it to the next day in the same week that satisfies Requirement 3, or drop it if none does, and SHALL tell the user what changed.
2. THE adjusting SHALL never schedule a workout in the past, never exceed the Weekly_Goal for the week (counting finished workouts), and never drop a Fitness_Test; a missed test SHALL be moved to the next available day that keeps Requirement 3, in the same week when possible, and otherwise to the first such day of the next Program week (a workout planned on that day may be moved or dropped to make room).
3. WHEN adjusting is off, THE Planner SHALL leave the Plan as built and SHALL show missed days as missed.
4. WHEN the user's answers or Weekly_Goal change, THE Planner SHALL rebuild the weeks that have not started and keep the finished weeks.

### Requirement 7: The Fitness_Test

**User Story:** As a user, I want to take the Army fitness test at the start and the end, so that I can see how I changed.

#### Acceptance Criteria

1. THE App SHALL run the Fitness_Test as in FM 7-22, Appendix A, in this order: push-ups (2 minutes), sit-ups (2 minutes), 2-mile run.
2. THE push-up and sit-up events SHALL each show the manual's event rules and key checkpoints in an info pop-up, a 10-second get-ready countdown, a 2-minute countdown with a large tap counter (one tap per correct repetition, with an undo), spoken time calls at 1 minute, 30 seconds and the last 10 seconds, and a final screen to confirm or correct the count.
3. BETWEEN events THE App SHALL show a rest timer of 10 minutes that the user can end early.
4. THE 2-mile run event SHALL offer GPS recording that stops automatically at 2 miles (reusing the Run feature) or a manual time entry (minutes and seconds), and SHALL show the manual's run rules.
5. THE App SHALL convert each result to points with the Scoring_Table for the user's age group and sex, show points per event and the total, and say whether each event is at or above 60 points and whether the total is at least 180, using only those facts.
6. IF the user skipped scoring, THEN THE App SHALL record and show raw results without points.
7. THE App SHALL record each test with its date, kind (pre-test, mid-test, post-test or practice), raw results, the age group and sex used, points and total, and SHALL keep every test.
8. THE user SHALL be able to take a practice test at any time, and THE App SHALL remind the user about a scheduled test the day before and on the day.
9. THE post-test and the pre-test SHALL use the same events and Scoring_Table for the same age group, and WHEN the age group changes during the Program, THE App SHALL use the age group chosen at the pre-test for both.
10. THE test screens SHALL fit on one phone screen at 390×844 and 375×667 without scrolling.
11. THE scoring SHALL be tested against known values from the published standards.

### Requirement 8: Weekly Check_In: weigh-in and photos

**User Story:** As a user, I want to record my weight and photos every week, so that I can see my progress over the Program.

#### Acceptance Criteria

1. WHEN a Program is active, THE App SHALL show a weekly Check_In on the first day of each Program week (and keep it due until done or skipped), with a weigh-in (the existing body weight entry) and optional front, side and back photos.
2. THE Check_In at the pre-test SHALL be marked "Start" and the Check_In in the post-test week SHALL be marked "End", and THE other Check_Ins SHALL be marked "Weekly".
3. THE App SHALL take photos with the camera or choose them from the photo library, show guidance text for each angle ("Stand tall, arms relaxed, whole body in frame"), and let the user retake before saving.
4. THE App SHALL resize each photo on the device to a maximum of 1280 pixels on the long side and JPEG-compress it before upload.
5. THE App SHALL save a photo locally when offline and upload it when the connection returns.
6. THE Photo_Service SHALL store each photo in a private S3 bucket under the signed-in user's own prefix, encrypted at rest, with no public access, and SHALL give out only short-lived upload and download links for that user's own photos.
7. THE App SHALL show the photos in a timeline by week, a compare view that shows any two photos of the same angle side by side (default: Start and latest, or Start and End), and a full-screen view.
8. THE user SHALL be able to delete any photo, and WHEN a photo is deleted, THE Photo_Service SHALL delete the stored file.
9. THE App SHALL NOT send photos or body measurements to the AI_Service, SHALL NOT analyze, score or comment on photos or weight, and SHALL show weight only as numbers.
10. THE camera and photo library permission requests SHALL explain why access is needed, and THE App SHALL work fully if permission is denied.

### Requirement 9: My Program and records

**User Story:** As a user, I want everything about my program in one place, so that I can look back at the whole journey.

#### Acceptance Criteria

1. THE App SHALL have a "My Program" screen, opened from Home and Settings, showing: the Program's weeks and phases with the current week marked and each week's finished and planned workouts; the Fitness_Tests with points and a start-versus-latest comparison; the weigh-in graph; the photo timeline and compare view; the Coach_Profile answers; and the Today and next Check_In dates.
2. THE App SHALL keep a record of every Program, Plan, test, Check_In, weigh-in, photo and answer, and SHALL NOT delete any of them unless the user deletes them.
3. THE CSV export SHALL add the Fitness_Test results (date, kind, raw results, points, total) and the Check_In weigh-ins, and THE photos SHALL be viewable and shareable one at a time from the full-screen view.
4. WHEN the user deletes their account, THE App SHALL delete the Coach_Profile, Programs, tests, Check_Ins and all photo files in the bucket along with all other data.
5. THE My Program screen MAY scroll.

### Requirement 10: AI assistance on AWS

**User Story:** As a user, I want to type in my own words and get short explanations, so that the Coach feels personal.

#### Acceptance Criteria

1. THE App SHALL call the AI_Service through its existing signed-in API, and THE AI_Service SHALL call Amazon Bedrock in the same AWS account and region, using a model chosen by configuration.
2. WHEN the user types text in the Coach's free-text box, THE App SHALL send it to the AI_Service, which SHALL return structured answers that the App validates against the allowed values before use, and THE App SHALL show them and require the user to confirm them before they change the Coach_Profile.
3. WHEN a Program is built, THE App SHALL ask the AI_Service for a "Why this program" explanation, and at the start of each week for a "This week" note, each of at most 80 words that uses only facts from the Plan (types, days, counts, phase and the user's own goals).
4. THE AI_Service SHALL pass every AI text through the Guardrail, and IF the text contains a health claim, medical advice, a promised result, body or weight commentary, a number the Plan does not contain, or more than 80 words, THEN THE AI_Service SHALL replace it with the fixed template text.
4a. THE AI explanations SHALL only describe what is scheduled (types, days, counts, phase, the user's stated goals) and SHALL NOT say what the training will do for the user; THE Guardrail SHALL treat outcome and purpose wording as a promised result, including "help you", "helps you", "designed to", "build a … base", "build strength", "improve", "increase", "boost", "develop", "get you", "make you", "so you can", "you will see", "you'll notice", "results", "gains", "transform", "achieve", "reach your goal", "ensure", "get stronger" or "get fitter" stated as an outcome, and "will" or "'ll" followed by an outcome verb (get, become, feel, see, notice, build, improve, gain, lose, reach).
5. IF the AI_Service is slow (more than 8 seconds), unavailable, over its daily limit or returns invalid output, THEN THE App SHALL use the fixed template text and the manual answers, and SHALL NOT block the Coach.
6. THE AI_Service SHALL limit each user to 20 AI calls per day, SHALL require a valid sign-in, SHALL send only the user's answers and the Plan's facts to Bedrock (no name, email, identifiers, photos, weights or test results), and SHALL NOT store the user's text.
7. THE AI_Service SHALL have permission to call only the configured Bedrock model.
8. THE App SHALL work fully without the AI_Service, with only the Planner and the templates.

### Requirement 11: Wording and safety

**User Story:** As the brand owner, I want the Guide to stay a scheduling and recording helper, so that the App never gives health advice.

#### Acceptance Criteria

1. THE Coach, the Plan, the Today screen, the Fitness_Test and the Check_In screens SHALL show a short line where the user first meets them: "VYBE is a tracking tool and doesn't give medical advice."
2. THE Guide's questions, templates and AI prompts SHALL be limited to scheduling, movement and form, with no health claims, no medical advice, no diet or weight advice, no body commentary and no promised results.
3. THE template texts and the Guardrail's banned list SHALL be covered by automated tests.
4. THE Guide SHALL treat a "lose weight" or similar answer in free text as the general fitness goal, without mentioning weight in any output.
5. THE Fitness_Test text SHALL describe the test and the scoring as the Army Physical Fitness Test standards from FM 7-22, and SHALL NOT claim a rank, fitness level or readiness for any job.

### Requirement 12: Data and sync

**User Story:** As a user, I want my answers, program, tests and photos saved with my account, so that they are there on any device.

#### Acceptance Criteria

1. THE App SHALL store the Coach_Profile, the Program, each week's Plan, each test, each Check_In and each photo's details with the user's other data using the same local-first sync, under their own keys.
2. THE server validation SHALL accept the new keys and reject malformed values and oversize items.
3. THE photo files SHALL live only in the private bucket, and THE synced photo record SHALL hold only the file's key, angle, kind, date and size.
4. THE new data SHALL be included in the existing account deletion.

### Requirement 13: Launch the Coach for every user once

**User Story:** As the owner, I want every user to go through the Coach on their next visit, so that everyone gets a plan.

#### Acceptance Criteria

1. WHEN a signed-in user opens the App and has not yet seen the Coach launch for the current launch version, THE App SHALL open the Coach before Home, whether or not the user finished the old Setup_Wizard.
2. THE launch SHALL skip users who already have an active Program.
3. FOR users who finished the old Setup_Wizard, THE Coach SHALL keep their saved name, units, voice, Apple Health and Spotify settings and SHALL skip those steps.
4. WHEN the user finishes the Coach or closes it, THE App SHALL record that the launch was seen, so it does not open again on later visits; THE user SHALL still be able to open the Coach from Home and Settings.
5. THE launch version SHALL be a single constant in the App, so a future update can launch the Coach again by raising it.

### Requirement 14: Start the planned session directly

**User Story:** As a user with a Program, I want Start to open exactly the planned session, so that I don't have to make choices.

#### Acceptance Criteria

1. WHEN the user taps Start for a Planned_Workout (on the Today screen or the Home "Today's plan" card), THE App SHALL start the planned session directly, without a choice screen, using the Planned_Workout's type and variant.
2. FOR Yoga, THE App SHALL start the Short flow for the `short` variant and the Full flow for the `full` variant.
3. FOR Basketball, THE App SHALL start Skill development drills for the `drills` variant and Open play for the `open` variant (Open play still asks its optional focus question).
4. FOR Calisthenics, THE App SHALL start today's workout (Preparation, the next Conditioning Drill, Recovery) and SHALL include the running drills when the Planned_Workout says so.
5. FOR Run, THE App SHALL open the run start screen ready to start a GPS run, and FOR the `speed` variant SHALL open the sprint intervals instead, labelled as the planned faster run.
6. FOR Strength, THE App SHALL open the planned workout day with Start ready, and FOR Plyometrics the next program day.
7. THE user SHALL still be able to choose a different workout from Home.
8. THE Planned_Workout SHALL carry the variant needed for these choices, and THE Planner SHALL set it deterministically.

### Requirement 15: Calisthenics drills follow the plan

**User Story:** As a user with a Program, I want each Calisthenics workout to use the drills that fit that point in my plan, so that I never have to pick drills and each week matches its phase.

#### Acceptance Criteria

1. THE Planner SHALL decide the drills of every Calisthenics Planned_Workout in a Program: always the Preparation Drill first and the Recovery Drill last, and in between either one Conditioning Drill or, for an easy workout, the Hip Stability Drill.
2. IN Foundation weeks, THE Conditioning Drill SHALL rotate Conditioning Drill 1, then Conditioning Drill 2, then Conditioning Drill 1 again.
3. IN Build weeks, THE Conditioning Drill SHALL rotate Conditioning Drill 1, 2 and 3 in order.
4. IN Peak weeks, THE Conditioning Drill SHALL follow the user's goals: with a running or sport goal and no strength or muscle goal, the order SHALL be Conditioning Drill 3, 1, 3, 2, repeating; with a strength or muscle goal and no running or sport goal, the order SHALL be Conditioning Drill 1, 2, repeating; otherwise the Build order.
5. IN the taper week, in the test week, and for every easy Calisthenics Planned_Workout (variant `short`), THE workout SHALL be the Preparation Drill, the Hip Stability Drill and the Recovery Drill, with no Conditioning Drill and no running drills.
6. THE Planner SHALL NOT place Conditioning Drill 3 on the day before a Fitness_Test or on the day after a Plyometrics or Basketball workout; WHEN Conditioning Drill 3 is due on such a day, THE workout SHALL use the next drill in that phase's order that is allowed, and Conditioning Drill 3 SHALL stay due for the next Calisthenics workout.
7. THE running drills (Hip Stability Drill and Running Drills 1 and 2) SHALL be added after the Conditioning Drill in Build weeks that include a Run, and in Peak weeks for users with a running or sport goal, only when Run is an allowed type and never on the day before a Fitness_Test.
8. THE rotation SHALL advance only when a planned Calisthenics workout is finished; WHEN a planned Calisthenics workout is missed, THE next Calisthenics workout SHALL use the drill that was missed, and the rotation SHALL continue from there.
9. THE drills SHALL be the same every time for the same Program, answers and finished workouts.
10. THE Today screen, the Home "Today's plan" card and My Program SHALL show the planned drill for each Calisthenics workout (for example "Calisthenics · Conditioning Drill 2"), and Start SHALL begin exactly those drills without a choice screen.
11. Programs created before this change SHALL get their drills the same way, with no saved data changed.
12. WHEN the user opens Calisthenics from the Home wheel outside the plan, THE App SHALL keep the current behavior (the next Conditioning Drill after the last one finished, with the drill list available).
13. THE drills themselves (their exercises, order, cadence and repetitions) SHALL NOT change.

### Requirement 16: No Army, YMCA or Air Alert references

**User Story:** As the owner, I want the App to stand on its own name, so that it has no references to the Army manual, the YMCA or Air Alert.

#### Acceptance Criteria

1. THE App SHALL NOT show, speak, export or send the words Army, U.S. Army, FM 7-22, field manual, DA Form, APFT, Army Physical Fitness Test, military, soldier, YMCA or Air Alert anywhere: screens, information sheets and their footers, voice prompts, notifications, the CSV export, the AI_Service prompts and templates, the iOS permission texts and the web page.
2. THE drills named "Military Movement Drill 1" and "Military Movement Drill 2" SHALL be renamed "Running Drill 1" and "Running Drill 2", and saved workouts that use the old names SHALL show the new names in history and summaries.
3. THE Fitness_Test SHALL be called "Fitness test" (push-ups in 2 minutes, sit-ups in 2 minutes and a 2-mile run), and its scoring line SHALL read "Points for <age group>, <sex>" or "Raw results only (no scoring)".
4. THE information sheets SHALL drop the "Based on U.S. Army Field Manual FM 7-22" footers; THE rest of their content SHALL stay.
5. THE code comments, identifiers, file names, scripts and README in the repository (outside `.kiro/specs`) SHALL NOT contain these words; THE Scoring_Table values, the drill content and the saved record formats SHALL NOT change.
6. AN automated test SHALL fail if any of these words appears in the App source, the Lambda source, the CDK stack, the web page, the iOS permission texts or the README.

### Requirement 17: Interval speed runs

**User Story:** As a user with a speed run in my plan, I want the App to tell me when to sprint and when to rest, so that I can run the intervals without watching a clock.

#### Acceptance Criteria

1. WHEN the user starts a Planned_Workout of type Run with variant `speed`, THE App SHALL open the Interval_Run start screen showing the planned warm-up, number of sprints, sprint time, rest time and cool-down, with a Start button and no other choice.
2. THE Interval_Run SHALL be a 5-minute easy warm-up, then the sprint and rest repeats, then a 5-minute easy cool-down.
3. THE Planner SHALL set the intervals deterministically from the Program phase and week: Build weeks start at 6 sprints of 30 seconds with 90 seconds of rest and add one sprint every two Build weeks up to 8; the first half of the Peak weeks use 6 sprints of 45 seconds with 90 seconds of rest, and the later Peak weeks 8 sprints of 45 seconds with 75 seconds of rest. THE intervals SHALL fit within the Planned_Workout minutes, with at least 4 sprints.
4. AT the start of each part, THE App SHALL say what to do ("Warm up, easy pace", "Sprint", "Rest, walk or jog easy", "Cool down, easy pace") with a distinct beep, and SHALL count down the last 3 seconds of each sprint and each rest with beeps and spoken numbers, using the chosen coach voice and beep settings.
5. THE screen SHALL show the current part in large text (SPRINT or REST), the time left in it, the repeat number ("Sprint 3 of 8"), the total time left, and Pause, Skip part and End buttons, and SHALL fit on one screen at 390x844 and 375x667 with no scrolling.
6. WHILE the App is in the background or the phone is locked, THE Lock Screen timer SHALL show the current part and its countdown, and the voice and beep cues SHALL continue.
7. THE run SHALL record GPS distance, time and route as a normal run does, and THE saved run SHALL also record the intervals planned and completed.
8. THE timing SHALL follow the wall clock, so pausing, locking the phone or a slow screen does not shift the cues.
9. WHEN the user ends early, THE App SHALL save the run with the completed intervals.
10. THE user SHALL also be able to choose "Intervals" on the Run start screen outside the plan, with a default of 6 sprints of 30 seconds and 90 seconds of rest.
11. THE interval wording SHALL be about timing and pace only, with no health claims or promised results.

### Requirement 18: Reliable photo key test

**User Story:** As the owner, I want the test runs to pass every time, so that a failing run always means a real problem.

#### Acceptance Criteria

1. THE photo key property test (infra/lambda/photo-keys.property.test.ts) SHALL NOT throw for any generated caller id, including values that cannot be turned into text.
2. THE test SHALL still check that only keys of the form photos/CALLER/UUID.jpg for the caller are accepted.
3. THE infra test run SHALL pass on 20 repeated runs with random seeds.

### Requirement 19: A clear missed-workout question

**User Story:** As a user going through the Coach, I want the missed-workout question to say exactly what each answer does, so that I can choose without guessing.

#### Acceptance Criteria

1. THE Coach SHALL ask "If you miss a workout, what should I do?" and SHALL offer two choices, each with one line saying what happens: "Move it to another day" ("I move it to your next free training day this week. If the week is full, I drop it.") and "Leave it as missed" ("Your plan stays as it is. Missed workouts show as missed.").
2. BELOW the choices, THE Coach SHALL say: "A missed fitness test is always moved to your next free day, whichever you choose."
3. THE summary SHALL show "Missed workouts: move them" or "Missed workouts: leave them".
4. WHEN a fitness test is missed, THE Planner SHALL move it as in Requirement 6 whatever the user chose, and SHALL leave missed workouts unchanged when the user chose "Leave it as missed".
5. THE saved answer SHALL stay the existing `adjust` field, so existing answers keep their meaning.

### Requirement 20: Clear Coach questions that shape the plan

**User Story:** As a user going through the Coach, I want each question to say what it means and to change my plan, so that a plan fits where I am today.

#### Acceptance Criteria

1. THE session length step SHALL ask "How much time do you have for a workout?" and SHALL say "This is the most time a workout will take. Some workouts are shorter."
2. THE experience step SHALL ask "Where are you right now?" for Lifting, Running and Yoga, with the answers "Starting out", "Getting back into it" and "Training regularly", and SHALL say "Think about today, not what you have done before." THE answers SHALL be stored in the existing `level` field (`new`, `some`, `experienced`), so saved answers keep their meaning.
3. FOR Running, THE Planner SHALL keep Run workouts at 20 minutes or less in Foundation weeks for "Starting out" and "Getting back into it", and SHALL add speed runs from the first Build week for "Training regularly", from the third Build week for "Getting back into it", and from the first Peak week for "Starting out".
4. THE Coach SHALL no longer ask "Can you run 20 minutes without stopping?"; THE saved `canRun20` SHALL be set from the Running answer (true for "Getting back into it" and "Training regularly"), and saved profiles without a Running answer SHALL keep their `canRun20` value.
5. FOR Yoga, THE Planner SHALL use only the Short flow in Foundation weeks for "Starting out" and "Getting back into it".
6. FOR Lifting, WHEN the answer is "Starting out" or "Getting back into it" and the goals include strength or muscle, THE Program SHALL have one more Foundation week and one fewer Build week, with the same total length and test weeks.
7. THE sport step SHALL say "VYBE trains for basketball and running." and SHALL ask "Do you play basketball?" with the answers "Yes, in season", "Yes, off season", "I want to learn or get better" and "No", stored in `sport` as `{ basketball, inSeason, learn }`.
8. THE Planner SHALL schedule Basketball only when the user has a court and either plays or wants to learn basketball, or chose the "Jump higher or play basketball" goal.
9. FOR "Yes, in season", THE Planner SHALL schedule at most one Basketball workout a week and no Plyometrics.
10. FOR "I want to learn or get better", every Basketball workout SHALL be Skill development drills; FOR "Yes, off season", Basketball workouts SHALL alternate drills and Open play as they do now.
11. THE summary SHALL show the answers in the same words as the questions.
12. THE new answers SHALL apply when a Program is built or its future weeks are rebuilt; past and finished weeks SHALL NOT change, and the Planner SHALL stay deterministic.

### Requirement 21: Only questions that change the plan

**User Story:** As a user going through the Coach, I want every question to matter, so that I do not answer anything twice or for nothing.

#### Acceptance Criteria

1. THE Coach SHALL NOT ask "Include a weekly yoga or stretch day?"; THE step that held it SHALL be removed, and saved `yogaDay` values SHALL be kept and ignored.
2. THE Coach SHALL NOT show the "Skip these movements" list; THE single question "Anything to leave out?" SHALL list Strength, Plyometrics, Calisthenics, Yoga, Basketball and Run. Saved `skip` values SHALL still be applied, so existing plans keep their meaning.
3. WHEN the goals include "Get stronger" and not "Build muscle", THE Strength workouts SHALL use the strength goal; WHEN they include "Build muscle" and not "Get stronger", THE Strength workouts SHALL use the muscle goal; THE Strength start screen SHALL then show that goal without asking for it, with Change still available. WITH both or neither, THE Strength screen SHALL behave as it does now.
4. THE equipment question SHALL offer one choice for lifting, "Gym with weights and machines", in place of "Gym with a barbell" and "Dumbbells", plus "Bodyweight only", "Basketball court", "Running route" and "Yoga mat". THE choice SHALL be stored as `equipment.gym`; saved profiles with `dumbbells` SHALL still allow Strength.
5. THE goal "Build a consistent habit" SHALL read "Build a consistent habit (workouts up to 30 min)", and WHEN that goal is chosen, THE workout length step SHALL say "Your habit goal keeps workouts to 30 minutes." and the summary SHALL show "Up to 30 min a workout (habit goal)".
6. THE goal "General fitness" SHALL stay as it is.
7. THE summary SHALL no longer show the removed answers.

### Requirement 22: Coach introduction

**User Story:** As a user opening the Coach, I want a short welcome that explains what we are about to do, so that I know why the questions are asked and what I get at the end.

#### Acceptance Criteria

1. BEFORE the first question, THE Coach SHALL show a welcome screen with the coach message "Welcome to VYBE. I'm your coach. Here's what we'll do together." and four short steps: "A few questions about you, your time and your gear (about 3 minutes)", "Your 3-month or 6-month plan, built from your answers", "A fitness test at the start and the end, so you can compare", "Each day, your next workout is ready when you open the App".
2. THE welcome screen SHALL say "You can skip any question and change your answers later in Settings." and "Your answers and photos stay private in your account."
3. THE welcome screen SHALL have one button, "Let's get started", and SHALL fit on one screen at 390x844 and 375x667 with no scrolling.
4. FOR an existing user (the one-time launch or "Meet your coach"), THE welcome SHALL greet them by first name and SHALL say that saved settings are kept.
5. THE welcome wording SHALL contain no health claims or promised results.

### Requirement 23: Workout reminders

**User Story:** As a user, I want to pick a time and get a reminder on my workout days, so that I train at the time I planned.

#### Acceptance Criteria

1. AFTER the training days question, THE Coach SHALL ask "When should I remind you to train?" with quick times (6:00 AM, 7:00 AM, 12:00 PM, 5:30 PM, 7:00 PM), "Other time" with a time picker, and "No reminders".
2. THE Coach and Settings SHALL let the user set a different time for any single training day ("Different time on some days").
3. ON each day that has a planned workout or fitness test, THE App SHALL send a local notification at the set time, titled "Time to train", with the body naming the planned session and its length (for example "Today: Strength, up to 45 min" or "Today: Fitness test"), and adding "Weekly check-in today" when a Check_In is due that day.
4. WITHOUT an active Program, THE App SHALL send "Time to train" on the chosen training days at the set time.
5. WHEN the planned workout of a day is finished before its reminder time, THE App SHALL cancel that day reminder.
6. WHEN the plan, the reminder times, the Program status or the day changes, THE App SHALL reschedule reminders for the next 14 days; paused and finished Programs SHALL get no workout reminders.
7. TAPPING a reminder SHALL open the App on the Today screen for that day.
8. THE App SHALL ask for notification permission when the user turns reminders on, with the reason "So I can remind you at the time you picked"; WHEN permission is denied, Settings SHALL say "Notifications are off for VYBE" with a button that opens the iPhone settings.
9. Settings SHALL have a "Workout reminders" section with On or Off, the time, and the per-day times; THE reminder settings SHALL sync with the account.
10. ON the web App, Settings SHALL say "Reminders work in the iPhone app." and SHALL schedule nothing.
11. THE existing fitness test reminders SHALL keep working, and a day with both SHALL get one workout reminder that names the test.
12. THE reminder wording SHALL be about the schedule only, with no health claims, no promised results and no guilt wording.

### Requirement 24: Pause at any time, and a break before the stretches

**User Story:** As a user in a guided workout, I want to pause at any moment and to start the stretches when I am ready, so that I can catch my breath after the warm-up run.

#### Acceptance Criteria

1. EVERY guided workout screen (Strength, Plyometrics, Calisthenics, Basketball drills and the Yoga player) SHALL show a Pause button at all times, in the same place, including during holds, breaks, timed sets and sprints.
2. WHILE paused, THE App SHALL stop every clock on the screen (the workout time, the exercise time, holds, breaks and sprint timers), stop the coach voice and beeps, cancel the pending break notification, and show a full-screen "Paused" panel with Resume and End workout.
3. WHEN the user taps Resume, every clock SHALL continue from where it stopped, and paused time SHALL NOT count as active time in the saved workout.
4. WHEN the user ends the warm-up run (taps Done), THE App SHALL show a "Ready for the stretches?" screen with the first stretch and a "Start stretches" button, and SHALL NOT start the first stretch hold until the user taps it.
5. A paused workout SHALL stay paused when the App is closed and reopened, and THE Lock Screen timer SHALL show "Paused".
6. THE GPS run and the Interval_Run SHALL keep their own Pause buttons as they are.
7. FOR every stretch and timed hold, THE coach SHALL say the stretch name (and the side or position when there is one) before "Get ready", for example "Overhead Arm Pull, right arm. Get ready."
8. ALL spoken words in the App SHALL use one voice, the coach voice chosen in Settings (or the default coach voice when none is chosen), and THE App SHALL never play two spoken lines at the same time; a new line SHALL stop the one before it.
