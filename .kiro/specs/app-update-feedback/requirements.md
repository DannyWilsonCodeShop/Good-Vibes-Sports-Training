# Requirements Document

## Introduction

This spec covers the app update list from field testing of VYBE Sports (iPhone app and mobile web). It mixes bug fixes, tweaks to the workout flow, and new features: guided stretch timing, a strength warm-up set, a setup pause between exercises, a voice picker, Spotify playback and volume fixes, a personal greeting with consistency encouragement (with separate first and last names), resume or restart of an unfinished workout, skipped exercises returning at the end, a level-up celebration, weekly body-weight logging, a first-run setup wizard, and a more developed color palette.

All new wording follows the app's existing rule: it is a progress-tracking tool, with no health, medical or fitness advice and no promised results.

## Glossary

- **App**: The VYBE Sports app, as the iPhone app (Capacitor) and the mobile web version.
- **Wizard**: The set-by-set workout screen.
- **Coach**: The App's spoken call-outs and beeps during a workout.
- **Working_Weight**: For a strength exercise and goal, a weight at which the user landed inside the rep range.
- **Baseline**: The workout(s) of an exercise in which no Working_Weight exists yet for the selected goal.
- **Warmup_Set**: A light, uncounted set done before the working sets of a weighted strength exercise.
- **Setup_Pause**: A timed pause before a strength exercise so the user can load the weights.
- **Active_Workout**: A workout that was started and not yet finished or discarded.
- **Setup_Wizard**: The first-run flow that collects the user's profile and preferences.
- **Palette**: The App's set of named colors used across all screens.

## Requirements

### Requirement 1: Guided stretch timing

**User Story:** As an athlete, I want each stretch to give me time to get into position and to switch sides, so that I hold each side for the full time.

#### Acceptance Criteria

1. WHEN a guided stretch starts, THE App SHALL show a 10 second get-ready countdown before the first position.
2. WHEN the get-ready countdown ends, THE App SHALL hold the first position for 30 seconds.
3. WHEN the first position ends, THE App SHALL show a 5 second switch countdown before the second position.
4. WHEN the switch countdown ends, THE App SHALL hold the second position for 30 seconds and then move to the next step.
5. WHILE a guided stretch runs, THE Coach SHALL announce each position, announce the switch, and beep during the last 3 seconds of each hold.
6. THE App SHALL apply this timing to both the warm-up and the cool-down stretches.
7. WHEN the user taps Done during a guided stretch, THE App SHALL move to the next step.

### Requirement 2: Strength warm-up set

**User Story:** As a lifter, I want a light warm-up set before my working sets, so that I can get loose without it affecting my weight suggestions.

#### Acceptance Criteria

1. WHEN a weighted strength exercise comes up and no set has been logged for it, THE Wizard SHALL show a Warmup_Set step before the first working set.
2. THE Wizard SHALL suggest a Warmup_Set weight of about 50% of the suggested working weight, rounded to the plate step, for 10 reps.
3. IF no working weight is known (Baseline), THEN THE Wizard SHALL ask the user to pick a light weight for the Warmup_Set.
4. THE App SHALL exclude the Warmup_Set from weight suggestions, personal records, progress graphs, set counts and level-ups.
5. THE App SHALL include the Warmup_Set in the CSV export, labeled as a warm-up.
6. WHEN the user skips the Warmup_Set, THE Wizard SHALL go to the first working set.

### Requirement 3: Setup pause between strength exercises

**User Story:** As a lifter, I want a set-up pause before each new exercise that shows what to load, so that I have time to get the weights ready.

#### Acceptance Criteria

1. WHEN the last set of a strength exercise is logged and another strength exercise follows, THE Wizard SHALL start a 2 minute Setup_Pause instead of the normal between-set break.
2. WHILE a Setup_Pause runs, THE Wizard SHALL show "Get set up", the next exercise's name and picture, and the weight to load.
3. IF the next exercise starts with a Warmup_Set, THEN THE Wizard SHALL show the Warmup_Set weight as the weight to load.
4. WHEN a Setup_Pause starts, THE Coach SHALL say the next exercise and the weight to load.
5. THE Wizard SHALL let the user add 30 seconds to a Setup_Pause or end it early.
6. WHILE a Setup_Pause runs and the App is in the background, THE App SHALL show the countdown on the Lock Screen and notify the user when it ends.

### Requirement 4: Voice choice

**User Story:** As a user, I want to pick the coach's voice, so that the call-outs sound the way I like.

#### Acceptance Criteria

1. THE App SHALL list the device's installed English voices in Settings and in the Setup_Wizard.
2. WHEN the user selects a voice, THE App SHALL play a short sample in that voice.
3. THE Coach SHALL use the selected voice for all call-outs.
4. IF the selected voice is no longer installed, THEN THE Coach SHALL use the device's default English voice.
5. THE App SHALL tell the user how to download Enhanced or Premium voices in iPhone Settings.

### Requirement 5: "Redo Typing" popup

**User Story:** As a user, I want no surprise "Undo/Redo Typing" popups during a workout, so that moving or shaking the phone doesn't interrupt me.

#### Acceptance Criteria

1. WHILE the App runs on iPhone, THE App SHALL not show the iOS shake-to-undo prompt.
2. THE App SHALL keep normal typing and editing in text fields.

### Requirement 6: Spotify playback start

**User Story:** As a user with Spotify connected, I want Play in the App to start my music, so that I don't have to open Spotify first.

#### Acceptance Criteria

1. WHEN the user taps Play and no Spotify device is active, THE App SHALL try to start playback on the iPhone's Spotify app.
2. IF playback still cannot start, THEN THE App SHALL show a message with a button that opens the Spotify app.
3. WHEN Spotify returns an error, THE App SHALL show a short message instead of doing nothing.

### Requirement 7: Spotify volume while the coach talks

**User Story:** As a user, I want my music at normal volume except while the coach is speaking, so that I can hear both.

#### Acceptance Criteria

1. WHILE the Coach is not speaking, THE App SHALL leave other apps' audio at full volume.
2. WHEN the Coach starts speaking, THE App SHALL lower other apps' audio.
3. WHEN the Coach finishes speaking, THE App SHALL restore other apps' audio to full volume.
4. THE Coach SHALL keep playing with the iPhone ringer on silent.

### Requirement 8: Names, greeting and encouragement

**User Story:** As a user, I want the App to greet me by name and encourage me to stay consistent, so that it feels personal.

#### Acceptance Criteria

1. THE App SHALL collect first name and last name as separate fields at sign-up and in the Setup_Wizard.
2. WHEN an existing user without a first name opens the App, THE App SHALL ask for first and last name once.
3. THE App SHALL let the user edit first and last name in Settings.
4. THE App SHALL greet the user on Home by first name and time of day.
5. THE App SHALL show one encouragement line on Home based on this week's workout count, the weekly goal and the streak of weeks the goal was met.
6. WHEN a workout starts or is saved, THE Coach SHALL address the user by first name.
7. THE App SHALL keep greeting and encouragement wording free of health claims and promised results.

### Requirement 9: Unfinished workout

**User Story:** As a user, I want to choose what happens to an unfinished workout, so that I can pick up where I left off or start fresh.

#### Acceptance Criteria

1. WHILE an Active_Workout exists, THE App SHALL show it on Home with Resume, Finish and save, and Discard options.
2. WHEN the user starts a new workout while an Active_Workout exists, THE App SHALL ask whether to resume it, finish and save it, or discard it and start the new one.
3. WHEN the user chooses Finish and save, THE App SHALL save the Active_Workout with the sets logged so far.
4. WHEN the user chooses Discard, THE App SHALL ask for confirmation before deleting the Active_Workout.

### Requirement 10: Skipped exercises return at the end

**User Story:** As a user, I want exercises I skip to come back at the end of the workout, so that I don't miss them.

#### Acceptance Criteria

1. WHEN the user taps Skip for now, THE Wizard SHALL move the exercise to the end of the remaining queue.
2. WHEN all other exercises are done, THE Wizard SHALL bring back each skipped exercise in the order skipped.
3. WHEN a returning exercise comes up, THE Wizard SHALL label it "Skipped earlier".
4. WHEN the user skips a returning exercise again, THE Wizard SHALL mark it skipped for today and show it on the All done screen with a Do it now option.
5. THE App SHALL have an automated test covering this flow.

### Requirement 11: Level-up celebration

**User Story:** As a lifter, I want a celebration when I move up to a heavier weight, so that I notice my progress.

#### Acceptance Criteria

1. WHEN a working set lands inside the rep range at a weight heavier than the user's best Working_Weight for that exercise and goal before this workout, THE Wizard SHALL show a level-up celebration.
2. WHEN a level-up happens, THE Coach SHALL say "Level up", the exercise and the new weight.
3. WHILE an exercise is in Baseline, THE Wizard SHALL not show a level-up.
4. THE App SHALL show level-ups for the workout on the summary screen.
5. THE App SHALL celebrate at most once per exercise per workout.

### Requirement 12: Weekly body-weight log

**User Story:** As a user, I want to log my body weight once a week, so that I can track it over time.

#### Acceptance Criteria

1. THE App SHALL let the user log a body weight with a date in the user's weight unit.
2. WHEN no body weight has been logged in the last 7 days, THE App SHALL show a reminder on Home with a Log weight button.
3. THE App SHALL show body weight as a dated line graph and list in Progress.
4. THE App SHALL let the user delete a body-weight entry.
5. THE App SHALL sync body-weight entries to the user's account and include them in the CSV and JSON exports.
6. THE App SHALL show body weight as a number only, with no health targets or ranges.

### Requirement 13: Setup wizard

**User Story:** As a new user, I want a short setup that walks me through my preferences, so that the App is ready before my first workout.

#### Acceptance Criteria

1. WHEN a user signs in and has not completed setup, THE App SHALL show the Setup_Wizard before Home.
2. THE Setup_Wizard SHALL collect, one step at a time: first and last name; weight unit; strength goal; weekly workout goal; optional current body weight; coach voice, voice on or off, and beeps; optional Apple Health; optional Spotify.
3. THE Setup_Wizard SHALL let the user go back a step and skip optional steps.
4. WHEN the user finishes the Setup_Wizard, THE App SHALL save the choices and not show the Setup_Wizard again.
5. THE App SHALL let the user run the Setup_Wizard again from Settings.
6. THE Setup_Wizard SHALL fit on one phone screen per step without scrolling.

### Requirement 14: Developed color palette

**User Story:** As the brand owner, I want a richer color palette built around the VYBE colors, so that the App looks more polished and on-brand.

#### Acceptance Criteria

1. THE App SHALL define a Palette that includes the existing dark navy background (#0f172a), purple (#7d27bd), orange (#eb8121), gold (#d6b481) and lavender (#d2b7e6).
2. THE App SHALL keep purple as the main action color and orange as the done, gains and personal-record color.
3. THE App SHALL use lavender (#d2b7e6) for accent text on dark backgrounds, replacing the current light purple text color.
4. THE App SHALL use gold (#d6b481) for achievement moments, including level-ups, streaks, weekly-goal met and the greeting.
5. THE App SHALL define every color once as a named theme value and use the names on all screens, with no hard-coded colors in screen code.
6. THE App SHALL keep body text and accent text readable on the dark background, meeting WCAG AA contrast (4.5:1 for normal text).
7. THE App SHALL use the Palette in the Lock Screen and Dynamic Island timer.

### Requirement 15: Vintage varsity logo

**User Story:** As the brand owner, I want the App to use the vintage varsity VYBE SPORTS logo, so that the brand looks the same everywhere.

#### Acceptance Criteria

1. THE App SHALL use the vintage varsity logo (`videos/Docs/Vintage varsity VYBE SPORTS logo.png`) on sign-in, Home, the Setup_Wizard and the launch screen.
2. THE App SHALL show the logo with its outer cream background removed and its inner cream outlines kept, so that it reads on the dark background.
3. THE App SHALL recolor the two rule lines beside SPORTS to lavender (#d2b7e6) so that they are visible on the dark background.
4. THE App SHALL use the VYBE arc from the logo, centered on navy, for the app icon, home-screen icon and favicon.

### Requirement 16: Basketball open play

**User Story:** As a basketball player, I want to log open play (pickup games) with a timer, a focus for the day and a short reflection, so that I can track my time on the court and what I worked on.

#### Acceptance Criteria

1. THE App SHALL offer "Open play" as an option in the Basketball category, next to the existing basketball workout.
2. WHEN the user starts Open play, THE App SHALL ask "What is going to be your focus as you play games today?" with a text field and a Skip option, before the timer starts.
3. WHILE Open play runs, THE App SHALL show the elapsed play time, the user's focus, a Break button and a Finish button on one phone screen without scrolling.
4. WHEN the user taps Break, THE App SHALL pause the play timer, show the break time counting up, and show a Resume button.
5. THE App SHALL count only time outside breaks as play time, and SHALL store the total break time separately.
6. WHEN the user taps Finish, THE App SHALL ask a closing question for the notes (for example "How did it go with your focus today?") with a text field and a Skip option, then save the session.
7. THE App SHALL save Open play with its date, play time, break time, focus and notes, show it in workout history and Progress, count it toward the weekly goal, and include it in the CSV and JSON exports.
8. WHILE Open play runs and the App is in the background, THE App SHALL show the play or break timer on the Lock Screen.
9. THE App SHALL treat an unfinished Open play session as an Active_Workout, so the Resume, Finish and save, and Discard choices apply to it.
10. THE App SHALL keep Open play prompts free of health claims and promised results.

### Requirement 17: Streaks and badges

**User Story:** As an athlete, I want to see my streaks and earn badges for milestones, so that I stay consistent and notice what I've done.

#### Acceptance Criteria

1. THE App SHALL show three streaks: a day streak (calendar days in a row with at least one finished workout), a week streak (Monday-to-Sunday weeks in a row with at least one finished workout) and a weekly goal streak (weeks in a row where the weekly goal was met).
2. THE App SHALL keep a streak alive through the current period until the period ends: the day streak counts today only once a workout is finished today, and is not broken until a full day passes with no workout; the week and weekly goal streaks follow the same rule for the current week.
3. THE App SHALL show the best (longest) value ever reached for each streak.
4. THE App SHALL award badges from the user's saved history, in these groups:
   - Workouts: first workout, 10, 25, 50, 100 and 250 workouts.
   - Training types: first strength, first plyometrics, first basketball and first run workout; all four types done at least once; first guided cool-down stretch finished.
   - Day streak: 3, 7, 14 and 30 days.
   - Week streak: 4, 12, 26 and 52 weeks.
   - Weekly goal: first goal met; goal met 4 and 12 weeks in a row.
   - Strength: baseline set (first finished strength workout), first level-up, 10 and 50 level-ups.
   - Basketball: 5 open play sessions; 10 hours of open play.
   - Running: run total of 10 and 50 miles (16 and 80 km for kilogram users).
   - Body weight: weighed in 4 weeks in a row.
   - Time of day: Early bird (workout started before 7 am), Night owl (workout started at 9 pm or later).
   - Comeback: a workout after 14 or more days without one.
5. THE App SHALL record each badge's earned date as the date of the workout or entry that first met it, and SHALL never remove an earned badge when new records are added.
6. WHEN a finished workout earns one or more new badges, THE App SHALL show them on the Summary screen in gold, and THE Coach SHALL announce them once.
7. THE App SHALL show the three streaks on Home in one compact row, and SHALL open an Awards screen from it, listing the streaks with their bests and every badge (earned badges in gold with their dates, locked badges muted with what is needed).
8. THE Awards screen SHALL fit on one phone screen, with the badge list scrolling inside its own area if needed.
9. THE App SHALL keep streak and badge wording free of health claims and promised results.

### Requirement 18: Home and polish round

**User Story:** As a user, I want a simpler Home screen, clean icons and fewer confusing options, so that the App is quick to use.

#### Acceptance Criteria

1. THE App SHALL use outlined line icons (SVG, drawn in the Palette colors) instead of emoji in the bottom tab bar, on Home and on the Basketball choice screen.
2. THE Settings screen SHALL no longer offer the JSON backup export; the CSV export SHALL stay.
3. THE Setup_Wizard SHALL show the logo fully, without cutting it off at the top, on every step at 390×844 and 375×667, including below the iPhone status bar.
4. THE Setup_Wizard name step SHALL ask "What should we call you?" with one First name field. Last name SHALL stay optional in Settings.
5. THE Coach voice choices SHALL be limited to Tessa, Daniel, Karen, Moira, Rishi and Samantha (any quality version of each), and THE App SHALL default to Tessa.
6. IF Tessa is not available on the device, THEN THE App SHALL use the first available voice from that list, and IF none of them is available, THEN THE App SHALL use the device default voice.
7. THE Home screen SHALL show a streak only when it is above zero, with a clear label such as "5-day streak", and SHALL never show "0 days", "0 weeks" or "0 goals".
8. WHEN the user taps Basketball, THE App SHALL show two equal choices: "Skill development drills" (the existing camp routine) and "Open play".
9. THE Home screen SHALL use the "Up next" layout: a greeting, a large card for the suggested next workout with a Start button, three smaller tiles for the other training types, a week strip showing the days with a finished workout this week and the weekly goal count, and a trophy button that opens Awards.
10. THE suggested next workout SHALL be the training type the user finished most often in the last 28 days (the most recent one on a tie), or Strength when there is none.
11. WHILE a workout is unfinished, THE Home screen SHALL replace the Up next card with the unfinished workout's Resume, Finish and save, and Discard choices.
12. THE Home screen SHALL fit on one phone screen at 390×844 and 375×667 in every state, including the weekly weigh-in reminder.

### Requirement 19: Simpler strength start

**User Story:** As a lifter, I want the Strength screen to go straight to today's workout, so that I'm not asked for my goal again every time.

#### Acceptance Criteria

1. WHEN the user taps Strength, THE App SHALL show today's workout (name, muscle groups, exercise count and time) with a Start button, without asking the user to pick a goal.
2. THE Strength screen SHALL show the current goal as one line (for example "Goal: Strength · 6-8 reps") with a Change link that opens a sheet with the three goals.
3. WHEN the user picks a goal in that sheet, THE App SHALL save it to Settings and close the sheet.
4. THE Strength screen SHALL keep the Change link for the workout day and the Edit link for the plan.
5. THE Strength screen SHALL fit on one phone screen at 390×844 and 375×667.

### Requirement 20: Running and open play pictures

**User Story:** As a user, I want pictures on the warm-up run, the Run screen and open play, so that every activity has art like the other exercises.

#### Acceptance Criteria

1. THE App SHALL show the running picture (`.agents/mockups/running.png`) on the Warm up run step and on the Run setup screen.
2. THE App SHALL show the basketball game picture (`.agents/mockups/basketball-game.png`) on the Open play focus question and playing screens.
3. THE App SHALL show these single-scene pictures on their own, without Start and End captions or the arrow.
4. THE screens with these pictures SHALL still fit on one phone screen at 390×844 and 375×667.

### Requirement 21: Calisthenics and mobility training

**User Story:** As an athlete, I want a fourth training category for bodyweight drills and mobility work, so that I can do the preparation, conditioning and recovery drills from the Army PRT manual (FM 7-22) in the App.

#### Acceptance Criteria

1. THE App SHALL offer "Calisthenics" (calisthenics and mobility) as a fourth training type, next to Strength, Plyometrics, Basketball and Run, on Home, in the Up next suggestion, in history, in Progress and in exports.
2. WHEN the user taps Calisthenics, THE App SHALL show the drills as selectable cards: Preparation Drill (10 exercises), Conditioning Drill 1 (5), Conditioning Drill 2 (5), Conditioning Drill 3 (10) and Recovery Drill (5).
3. THE Calisthenics screen SHALL start with Preparation Drill, the next Conditioning Drill in rotation (1, then 2, then 3, then 1) and Recovery Drill selected, and SHALL let the user select or deselect any drill, with at least one selected before Start is enabled.
4. WHEN the user taps Start, THE App SHALL build one workout from the selected drills in the order Preparation, Conditioning 1, 2, 3, Recovery, with each exercise in the manual's order.
5. FOR each Preparation and Conditioning exercise, THE Wizard SHALL show the start and end pictures, the name, the cadence (Slow or Moderate) and a repetition counter that starts at 5 and allows 1 to 10, and SHALL log the repetitions done.
6. THE Wizard SHALL run the Recovery Drill with the existing guided stretch (Requirement 1), and SHALL log each stretch as done.
7. THE App SHALL show an "i" button on every drill card and on every exercise in the Wizard, and WHEN tapped, THE App SHALL open an info pop-up.
8. THE exercise info pop-up SHALL show the exercise name, its cadence, the body areas it focuses on, why it is used (its purpose), how it is done (the counts, in order) and form tips, and SHALL close with a Close button or by tapping outside it.
9. THE drill info pop-up SHALL show what the drill is for, what it contains, how many repetitions to do, and a credit line that the drills are based on U.S. Army FM 7-22.
10. THE info wording SHALL describe movement skills and form only, and SHALL contain no health claims, medical advice or promised results.
11. IF an exercise picture is missing, THEN THE App SHALL show the exercise without the picture and SHALL keep the rest of the screen working.
12. THE App SHALL count a finished Calisthenics workout toward the weekly goal, the day and week streaks and the workout-count badges, and SHALL add a "First calisthenics" badge and an "All five types" badge without changing the existing "All four types" badge or removing any earned badge.
13. THE App SHALL list finished Calisthenics workouts on Progress, and SHALL write one export row per exercise with its repetitions.
14. THE Calisthenics screens SHALL fit on one phone screen at 390×844 and 375×667 without scrolling, except for the info pop-up, which MAY scroll inside itself.
15. THE spec folder SHALL include a list of the pictures to create (`calisthenics-images.md`), with file names, positions and manual pages.
