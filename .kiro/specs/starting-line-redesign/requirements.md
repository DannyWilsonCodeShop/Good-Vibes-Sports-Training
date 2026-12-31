# Requirements Document

## Introduction

The App is renamed from VYBE Sports to Starting Line and gets a simpler look and flow. A new logo (a running-track mark with a coral start line and the "STARTING LINE" wordmark in teal) replaces the old one. A new palette called Fresh (teal, coral, mint and navy on white) replaces the warm cream theme across the whole App. Home becomes "the plan as a track": one progress bar for the Program, the week as a lane from finished to today to next, and one Start button. The chat-style Coach becomes an 8-step setup with one question per screen and large tap cards, ending in a "Your plan is ready" screen.

The planning rules, the workouts, the saved data and the AWS services stay as they are. Only names, colors, layout and the order of the setup questions change.

## Glossary

- **App**: The Starting Line app (iPhone via Capacitor, and mobile web), formerly VYBE Sports.
- **Brand_Name**: "Starting Line".
- **Logo**: The full logo image: the track mark and the "STARTING LINE" wordmark (source file `.agents/mockups/Recolored Starting Line track logo.png`).
- **Track_Mark**: The track part of the Logo on its own (navy track, mint lane lines, coral start line), used where the full Logo does not fit, such as the app icon.
- **Fresh_Palette**: The App colors: primary teal `#0FA3A3`, teal for text and links `#0A7A7A`, coral accent `#FF7A59` (shapes only, never text on white), mint tint `#E7F7F5`, navy ink `#1E293B`, secondary text `#5B6472`, label text `#6B7280`, inactive icons `#9AA1AC`, fills `#F1F2F4`, dividers `#EEF0F2`, borders `#D9DCE1`, background `#FFFFFF`, plus a danger red kept from the current theme.
- **Home_Track**: The new Home screen described in Requirement 3.
- **Setup**: The new 8-step setup that replaces the chat-style Coach screen.
- **Program**, **Planned_Workout**, **Coach_Profile**, **Fitness_Test**, **Check_In**: As defined in the AI Training Guide spec.

## Requirements

### Requirement 1: Rename to Starting Line

**User Story:** As the owner, I want the App to be called Starting Line everywhere a user can see it, so that the new name is the only one people know.

#### Acceptance Criteria

1. THE App SHALL show the Brand_Name in every place a user can see or hear the name: the iPhone Home Screen name, the web page title and install name, the sign-in screen, the Setup, Settings, notifications, the Lock Screen timer, permission texts, voice lines, the privacy and support pages, exported file names and the README.
2. THE App SHALL NOT show, speak or export "VYBE", "VYBE Sports" or "Good Vibes" anywhere a user can see or hear it.
3. THE internal names that users never see SHALL stay as they are, so nothing breaks: the iOS bundle id `com.vybesports.app`, the AWS stack and resource names, the GitHub repository, the Spotify redirect address, the `VybeTimer` extension target and saved storage keys.
4. AN automated test SHALL fail if "VYBE", "VYBE Sports" or "Good Vibes" appears in user-facing text in the App source, the web page, the public pages, the iOS permission texts or the iOS display name.

### Requirement 2: Logo, icon and Fresh_Palette

**User Story:** As the owner, I want the new logo and colors throughout the App, so that it looks inviting and consistent.

#### Acceptance Criteria

1. THE App SHALL use the Logo in the header of Home, on the sign-in screen and on the Setup welcome screen, sized so the wordmark stays readable on a 375-point-wide screen.
2. THE iPhone app icon SHALL use only the words STARTING LINE from the Logo, with no Track_Mark, arranged for readability at thumbnail size, with no transparent pixels. The approved design is a teal gradient background with a soft top highlight, white letters with a navy outline and soft shadow, and a short coral bar under LINE. THE web icons and iPhone splash screen MAY keep the Track_Mark.
3. THE App SHALL use the Fresh_Palette on every screen, including the workout, run, yoga, fitness test, check-in, progress and settings screens, by changing the theme colors in one place.
4. THE coral accent SHALL be used only for shapes (rings, bullets, the start line), and text SHALL meet a contrast of at least 4.5 to 1 against its background, except large bold text of 18 points or more, which SHALL meet at least 3 to 1.
5. THE `.tsx` files SHALL contain no hex colors; colors SHALL come from the theme.
6. THE Logo SHALL be included at a resolution that stays sharp on a 3x iPhone screen, and THE App SHALL load it from its own files (not from the network).

### Requirement 3: Home as the plan on a track

**User Story:** As a user with a Program, I want Home to show where I am in my plan and what is next, with one Start button, so that I never have to think about what to do.

#### Acceptance Criteria

1. WITH an active Program, Home SHALL show, from top to bottom: the Logo; a greeting with the first name ("Morning, Danny", "Afternoon, …", "Evening, …" by local time); the line "Week N of W · <Phase>"; a progress bar of the Program with "Start test · <date>" at the left and "Finish test · <date>" at the right; the week as a vertical track; and "Do something else today".
2. THE week track SHALL list this week's Planned_Workouts, tests and Check_Ins in day order: finished items with a filled teal check and a short result ("Done · 2.1 mi", "Done · 32 min"); today's item as a mint card with the day, the session name in large letters, its detail ("Push day · up to 45 min", "Conditioning Drill 2 · 30 min", "Short flow · 30 min") and a Start button; and upcoming items with an empty circle, the day, the name and the detail.
3. Start on today's card SHALL start the planned session directly, as it does now (AI Training Guide Requirement 14).
4. WHEN today has no planned item, today's card SHALL say "Rest day" with the next planned item and its day, and SHALL offer "Do something else today".
5. WHEN today's item is finished, its card SHALL show "Done for today" with the result, and the next item SHALL be marked as up next.
6. "Do something else today" SHALL open a simple list of the six training types (with their pictures) that starts a workout outside the plan, as the wheel does today.
7. WITHOUT an active Program, Home SHALL show the Logo, the greeting, a card "Set up your plan" with a Start setup button, and "Do something else today".
8. THE tab bar SHALL have three tabs: Today (Home), My plan (the My Program screen) and Settings; progress, badges and history SHALL be reachable from My plan.
9. Home SHALL fit on one screen with no scrolling at 390x844 and 375x667 for a week of up to 7 items; on the smaller screen the upcoming items MAY be shortened to one line each.
10. THE type wheel, the badge strip and the dashboard cards SHALL be removed from Home.

### Requirement 4: An 8-step setup

**User Story:** As a new user, I want a short setup with one clear question per screen, so that I can get my plan quickly without reading a chat.

#### Acceptance Criteria

1. THE Setup SHALL replace the chat-style Coach screen for new users, for the one-time launch and for "Set up your plan" and "Redo my plan" in Settings, and SHALL keep the same answers and Program building as today.
2. THE Setup SHALL start with a welcome screen showing the Logo, "Let's set up your plan", "About 3 minutes. Skip anything.", four numbered steps ("Answer 8 quick questions", "Get a 3 or 6 month plan", "Take a short fitness test", "Open the app, press Start"), "Your answers and photos stay private." and one button "Get started". FOR an existing user, the heading SHALL be "Welcome back, <first name>" and the screen SHALL say "Your saved settings are kept."
3. THE Setup SHALL have these 8 steps, in this order, each on its own screen:
   1. About you: first name, units, and body weight (optional).
   2. Goals: up to two goals, as today.
   3. Your level today: Lifting, Running and Yoga, as today.
   4. Your week: training days, time per workout (with the habit note), and the reminder time (with "Different time on some days").
   5. Your gear: Gym with weights and machines, Bodyweight only, Basketball court, Running route, Yoga mat.
   6. Basketball and leave-outs: "Do you play basketball?" with its four answers, then "Anything to leave out?".
   7. Your plan: workouts per week, program length, start date, fitness test timing, and what to do about missed workouts.
   8. Test scoring (optional): age group and sex for the points, with "Skip scoring".
4. EACH step screen SHALL show a Back arrow, "Step N of 8", Skip, a progress bar, the question in large text, a one-line hint where needed, large tap cards (selected cards in mint with a teal border and check), and one Continue button at the bottom.
5. EACH step screen SHALL fit on one screen with no scrolling at 390x844 and 375x667; WHEN a step has more than fits (for example the per-day reminder times), THE extra part SHALL open as a sheet over the step.
6. AFTER step 8, THE Setup SHALL show "Your <W>-week plan" with the workouts per week and days, the phases as a small track, "First up" (the first item, usually the Fitness_Test), "Your answers" with Edit links that open the matching step, and one button "Start my plan".
7. THE coach voice, beeps, Apple Health, Spotify and starting photos SHALL NOT be part of the Setup; they SHALL stay in Settings, and the first Check_In SHALL ask for starting photos.
8. THE free-text note and its AI parsing SHALL be removed from the Setup; THE AI_Service SHALL still write the short plan explanation.
9. THE Setup SHALL save progress after each step, so closing the App resumes at the same step; saved progress from the old Coach SHALL resume at the matching new step.
10. THE Setup SHALL use no chat bubbles or coach avatar.
11. THE wording SHALL contain no health claims or promised results, and THE brand test SHALL pass.

### Requirement 5: Nothing else changes

**User Story:** As a user, I want my plan, workouts and history to stay as they are, so that the redesign does not cost me anything.

#### Acceptance Criteria

1. THE Planner rules, the workouts, the scoring, the reminders, the sync and the saved data formats SHALL NOT change.
2. EXISTING users SHALL keep their Program, history, settings and sign-in after the update, with no new sign-in and no new permission prompts.
3. ALL existing tests SHALL keep passing, updated only where they check names, colors or removed Home and Coach elements.

### Requirement 6: Recorded coach voice

**User Story:** As a user, I want a natural recorded coach instead of generated speech, so that workout guidance sounds human and consistent.

#### Acceptance Criteria

1. THE App SHALL play locally bundled recorded cues by stable cue id, using one consistent voice, and SHALL NOT assemble recorded and generated voices within one workout.
2. THE source WAV masters SHALL stay outside the shipped App; THE build pipeline SHALL validate names and format, then create mono AAC M4A assets at 48 kHz and about 64 kbps.
3. THE App SHALL load only the current cue and preload the next cue; it SHALL NOT load the full voice library at startup.
4. A new cue SHALL stop the previous cue, Pause SHALL stop playback, and Resume SHALL not replay a cue that already finished.
5. IF a recorded file is missing or cannot play, THE workout SHALL continue with the visual instruction and beep and SHALL NOT fall back to a different generated voice.
6. Settings SHALL have a Recorded coach preview for the installed Batch 1 cues. The current generated coach SHALL remain the production workout voice until all required batches are installed and coverage tests pass.
7. A manifest and automated tests SHALL verify every expected filename, detect duplicate cue ids, and report every spoken call site that has no recorded cue mapping.
8. THE Batch 1 preview SHALL add no more than 2 MB to the production assets and SHALL not add a measurable Home or Setup startup request.
9. THE App SHALL NOT deploy the recorded coach as the workout default until all seven batches have been supplied, converted, tested on an iPhone and approved.

### Requirement 7: Complete recorded coach

**User Story:** As a user, I want every workout cue to use the same recorded coach, so that no generated or second voice appears.

#### Acceptance Criteria

1. THE build pipeline SHALL validate and import all seven supplied archives, exactly 312 unique WAV files, and SHALL convert them to app-ready M4A files without shipping the WAV or ZIP files.
2. THE App SHALL replace every generated speech call site in Strength, Plyometrics, Calisthenics, Basketball, Yoga, runs, intervals, stretches and the Fitness_Test with recorded cue ids or recorded cue sequences.
3. THE App SHALL use visual text for changing values that were intentionally not recorded (personal names, weights, pace, distance, results, badge names and weekly totals), and SHALL NOT generate speech for them.
4. A cue sequence SHALL play in order, use one voice, stop immediately when a newer cue starts or the user pauses, and preload at most the next cue.
5. THE existing voice On or Off setting SHALL control the recorded coach. Settings SHALL remove the generated-voice picker and SHALL keep the beep setting. Existing saved voice settings SHALL migrate without losing the On or Off choice.
6. THE text-to-speech runtime, package, native registration and patch SHALL be removed when no production call site uses it. Internal storage values MAY remain for compatibility but SHALL be ignored.
7. RECORDED_COACH_READY SHALL become true only when automated coverage finds zero production generated-speech call sites and every referenced cue file exists.
8. THE complete compressed voice library SHALL be no more than 10 MiB and SHALL make zero audio requests before a workout, preview or other explicit voice action.
9. IF any cue fails to play, THE workout SHALL continue with its visual text and beep and SHALL NOT switch to generated speech.
10. THE complete recorded coach SHALL be synced to the Documents iOS copy and built for a physical-iPhone test, but SHALL NOT be deployed to AWS or pushed until the owner approves the voice, pause, background audio and music ducking behavior on the phone.

### Requirement 8: Race-track sign-in background

**User Story:** As a user opening Starting Line, I want the sign-in page to feel like it sits on a running track, so that the first screen expresses the brand.

#### Acceptance Criteria

1. THE sign-in page SHALL use a full-screen perspective running track as a decorative background: navy track, mint lane lines and a coral starting line, wide at the bottom and narrowing toward the top.
2. THE Starting Line wordmark SHALL appear above a white or lightly translucent sign-in card, and THE Track_Mark SHALL NOT be repeated as a separate logo on that page.
3. THE sign-in card, labels, inputs, errors and buttons SHALL meet the existing contrast rules and remain readable over the track.
4. THE background SHALL be a locally bundled SVG, marked decorative for accessibility, with no animation and no network dependency.
5. THE complete page SHALL fit without scrolling or horizontal overflow at 390x844 and 375x667, including the keyboard-closed Sign in, Create account and confirmation states.
6. THE track background SHALL NOT appear behind authenticated Home or workout screens.

### Requirement 9: Physical Fitness Tests only

**User Story:** As a user, I want tests to match the Program milestones, so that every test has a clear purpose.

#### Acceptance Criteria

1. THE App SHALL call the flow a Physical Fitness Test, with a Pre-test before the Program begins, a Post-test at the end, and a Benchmark test at the halfway point of a 26-week Program.
2. THE App SHALL NOT offer or create a Practice test anywhere in Settings, My plan, Home or the test flow.
3. FOR every new Program, THE Pre-test SHALL be scheduled before week 1; THE Setup SHALL not offer an in-week-1 choice.
4. A 12-week Program SHALL contain a Pre-test and Post-test only. A 26-week Program SHALL also contain one Benchmark test in week 13.
5. User-facing text SHALL say Pre-test, Benchmark test and Post-test. The internal legacy mid identifier MAY remain for saved-data compatibility.
6. Existing saved Practice test records MAY remain readable in history and export for compatibility, but SHALL be labeled Physical Fitness Test and SHALL not create an entry point for another one.
7. DURING the two-minute Push-up and Sit-up events, THE App SHALL show the timer and countdown without a tap counter or Undo control. WHEN each event ends, THE App SHALL ask How many reps did you complete, accept a number from 0 to 300, and save that confirmed number for scoring.
8. EVERY large Physical Fitness Test clock (the 10:00 rest, the 2:00 events, the get-ready countdown and the 2-mile run clock up to 59:59) SHALL fit inside the screen width with no clipping or horizontal scrolling at 390x844 and 375x667.
9. WHEN the user enters a 2-mile run time by hand, THE App SHALL show two number-pad fields, minutes and seconds, with a fixed colon between them, so no colon has to be typed. Minutes SHALL accept 0 to 99 and seconds 0 to 59; the time SHALL save only when both fields hold whole numbers in range and the total is above zero.

### Requirement 10: Clear leave-out choices

**User Story:** As a user setting up a plan, I want each leave-out choice to describe the result, so that I know exactly what I am removing.

#### Acceptance Criteria

1. UNDER Anything to leave out, THE six pills SHALL read: No lifting, No Plyometrics, No Calisthenics, No Yoga, No Basketball and No running.
2. THE stored PlanType ids and Planner behavior SHALL stay unchanged.
3. THE ready summary SHALL use the same No wording for selected exclusions.

### Requirement 11: Complete countdown playback

**User Story:** As a user following a timed event, I want to hear every countdown number and the Go cue without clipping, so that the spoken timing is clear.

#### Acceptance Criteria

1. EVERY spoken countdown SHALL play as one protected ordered sequence: 3, 2, 1, Go for workout starts and intervals; 10 through 1 followed by Stop for timed Physical Fitness Test events.
2. A later cue in the same protected sequence SHALL wait for the prior recording to finish and SHALL NOT flush or cut it off.
3. An unrelated new instruction, Pause, Stop or leaving the screen SHALL still cancel the complete protected sequence immediately.
4. The visual wall-clock timer SHALL remain authoritative; audio MAY finish slightly after the visual transition but SHALL not replay stale cues.
5. Tests SHALL use real source cue durations or mocked ended events to prove that number 1 finishes before Go and that no cue is clipped.

### Requirement 12: One locked coach voice

**User Story:** As a user, I want the coach to be the same voice in every cue, so that a workout never switches speakers.

#### Acceptance Criteria

1. ALL 312 recorded cues SHALL be generated with Amazon Polly, generative engine, voice Matthew, US English, from the scripts in the voice-scripts.json file in this spec folder, keeping every existing cue id and file name.
2. THE generation script SHALL be repeatable, SHALL run with the owner AWS profile, and SHALL write only to the app audio folders and the build report; it SHALL fail without replacing any file when a cue cannot be generated.
3. THE generated files SHALL be converted to the same 48 kHz mono AAC M4A format, trimmed to at most 0.15 seconds of leading and 0.25 seconds of trailing silence, and loudness-matched across cues.
4. THE complete library SHALL stay at or below 10 MiB, and every manifest cue SHALL have a file.
5. THE previous mixed-voice source archives SHALL NOT be used for the app library any longer and SHALL NOT be shipped.
6. A new cue added later SHALL be generated by adding its script to the scripts file and running the same script, with no other manual steps.
