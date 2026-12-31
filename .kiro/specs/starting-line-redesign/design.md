# Design Document

## Overview

Four changes, in this order: the theme and logo (one place for colors, new image files), the rename (user-facing strings only), the Home_Track screen, and the 8-step Setup. Engines, data and AWS stay as they are. The mockups are the artifacts "Starting Line – Home B and setup in Fresh" from the design conversation; the Logo source is `.agents/mockups/Recolored Starting Line track logo.png`.

## Architecture

```mermaid
flowchart LR
  Theme[styles.css variables + theme.ts] --> Screens[All screens]
  Brand[brand.ts BRAND_NAME + logo assets] --> Screens
  Home[screens/HomeTrack.tsx] --> Plan[engine/coach today/adapt helpers]
  Setup[screens/Setup.tsx + setupSteps.ts] --> Profile[Coach_Profile + buildProgram]
```

## Components and Interfaces

### Theme (`app/src/styles.css`, `app/src/theme.ts`)

- Replace the cream theme variables with the Fresh_Palette, keeping the variable names so every screen changes at once: `--bg #FFFFFF`, `--card #FFFFFF`, `--line #EEF0F2`, `--border #D9DCE1`, `--text #1E293B`, `--muted #5B6472`, `--label #6B7280`, `--accent #0FA3A3`, `--accent-ink #FFFFFF`, `--accent-tint #E7F7F5`, `--accent-text #0A7A7A`, `--coral #FF7A59`, `--fill #F1F2F4`, `--icon #9AA1AC`.
- Existing variables with other roles (`--gold*`, `--done*`, `--chip`) are mapped to Fresh colors: `--done` → teal, `--done-tint` → mint, `--done-text` → `#0A7A7A`, `--gold` → coral (shapes only), `--gold-text` → `#0A7A7A`, `--chip` → `#1E293B`. `--danger` stays.
- `theme.ts` (status bar and native colors) uses the same values; the status bar style is dark text on white.
- A unit test computes the contrast of each text/background pair used by the theme and checks Requirement 2.4.

### Brand (`app/src/brand.ts`, assets)

- `BRAND_NAME = 'Starting Line'`; every user-facing "VYBE"/"VYBE Sports" string uses it or the literal new name.
- Assets made from the Logo PNG (trimmed of white margins): `public/logo.png` (full Logo, 3x for a 240-point width), `public/track-mark.png`; app icon set (1024 and the sizes in `AppIcon.appiconset`) from the teal STARTING LINE wordmark only, with no Track_Mark, stacked STARTING over LINE for legibility and centered on mint `#E7F7F5` with no alpha; `Splash.imageset` with the Track_Mark on white; `favicon.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` from the Track_Mark.
- `capacitor.config.ts` `appName` and `Info.plist` `CFBundleDisplayName` become "Starting Line"; `appId` stays `com.vybesports.app`. `manifest.webmanifest` `name`/`short_name`, `index.html` `<title>`, `privacy.html`, `support.html`, the Live Activity labels, notification titles, permission texts and voice lines change.
- `brand.test.ts` (existing) gains the old-name patterns for user-facing files: `app/src/**` string literals and JSX text (excluding storage keys and identifiers), `app/index.html`, `app/public/**/*.{html,json,webmanifest}`, `Info.plist` display name and usage strings.

### Home_Track (`app/src/screens/HomeTrack.tsx`)

- Data: the displayed current week (`displayWeeks` and `todayView` from `engine/coach/today.ts`), the Program dates (first test and post-test dates), `caliPlanLabel`, yoga variant labels and session results (distance for runs, duration otherwise).
- Layout per the mockup: Logo, greeting (`greetingFor(hour)`), "Week N of W · Phase", progress bar (`programProgress(program, weeks, today)` → fraction), the vertical track list, today's mint card with Start (`startPlanned(item)` from App.tsx), "Do something else today".
- States: today planned, today done, rest day (next item), no Program ("Set up your plan").
- "Do something else today" opens `TypePicker` (a sheet listing the six types with their category pictures) that calls the existing setup screens.
- Replaces `TrainHome`/`HomeDashboard`/`TypeWheel` on the Today tab; those components are deleted when no longer used.
- Tab bar: Today, My plan, Settings; the Progress screen and Awards move under My plan.

### Setup (`app/src/screens/Setup.tsx`, `app/src/screens/setupSteps.ts`)

- `SETUP_STEPS = ['welcome','about','goals','level','week','gear','sport','plan','scoring','ready']`; `resumeSetupStep(saved)` maps old Coach step ids to the new ones (name/units/weight → about; goals → goals; experience → level; days/length/reminders → week; equipment → gear; sport/avoid → sport; adjust/weekly/program → plan; scoring → scoring; note/confirm/photos/voice/health/spotify/summary → ready).
- Each step is a component with the shared `StepFrame` (Back, "Step N of 8", Skip, progress bar, title, hint, body, Continue). Cards use `ChoiceCard` (mint + teal border + check when selected).
- Answers write to the same Coach_Profile and settings fields as today; "ready" calls the same build path as CoachGuide's "Start my program" (buildProgram, explanation request, save, reminders).
- Sheets: per-day reminder times and the start-date picker open as bottom sheets so each step fits.
- `CoachGuide.tsx` and its chat styles are removed once Setup replaces every entry point; `COACH_LAUNCH_VERSION` logic opens Setup.

## Data Models

No changes. Coach_Profile, settings, Program, weeks, sessions and records keep their formats. `profile.step`/`settings.setupStep` values from the old Coach are mapped by `resumeSetupStep`.

## Error Handling

- Missing or failed AI explanation: the plan screen uses the template text, as today.
- Missing logo file at runtime: the header shows the Brand_Name as text.

## Testing Strategy

- Unit tests: palette contrast pairs; `greetingFor`; `programProgress`; Home_Track state selection (planned, done, rest, no Program) as a pure helper; `resumeSetupStep` mapping for every old step id; step order and count; brand test for old names.
- Browser checks at 390x844 and 375x667: Home in all four states with 3, 5 and 7 items, no scrolling; every Setup step and sheet, no scrolling; Start from Home opens the planned session; a workout screen and Settings in the new colors.
- iOS: Release build, app icon and splash present in the asset catalog, display name "Starting Line".

## Correctness Properties

### Property 1: Old step ids always resume
*For any* saved old Coach step id or new Setup step id (or none), `resumeSetupStep` returns a valid Setup step, and the order of the returned steps follows the order of the old steps.
**Validates: Requirements 4.9**

### Property 2: Home shows the right card
*For any* active Program, weeks, finished sessions and date, the Home_Track state helper returns exactly one today state (planned, done or rest), the listed items are this week's items in day order, and a planned state's item equals `todayItem` for that date.
**Validates: Requirements 3.2, 3.4, 3.5**

### Recorded coach (app/src/coach/recordedAudio.ts, voiceManifest.ts; Requirement 6)

- Source archives stay under .agents/mockups and are never shipped. scripts/build_voice.py validates the expected filenames and WAV metadata, trims neither speech nor intentional silence, and converts each cue with afconvert to 48 kHz mono AAC at 64 kbps under app/public/audio/coach.
- voiceManifest.ts is the typed list of cue ids, relative files, batches and scripts. Batch 1 contains 66 ids. A manifest test checks uniqueness, files and a 2 MB Batch 1 size budget.
- RecordedAudioPlayer owns one HTMLAudioElement on web and Capacitor, uses preload none globally, loads the current cue, preloads only an explicitly supplied next cue, flushes when a newer cue starts, and exposes stop. The existing audio duck and unduck bridge wraps playback on iPhone.
- During incomplete coverage, Settings has a preview that plays coach-sample, get-ready, go, rest-90 and done. Workout call sites continue using the existing generated coach. A RECORDED_COACH_READY constant stays false until all seven batches and the call-site coverage test are complete. No mixed mode is allowed.
- A failed cue resolves without throwing; the visible workout and beep continue.

### Complete cue mapping (Requirement 7)

- The voice build script has seven exact batch manifests and produces batch folders under public/audio/coach. The complete typed manifest has 312 unique CueIds and one file per id.
- RecordedAudioPlayer adds playSequence(ids): it owns a generation token, plays one clip at a time, preloads only the next clip, and resolves success or failure without blocking the workout. A newer cue or stop invalidates the complete sequence.
- coach/cues.ts maps session item keys and workout events to cue ids: Strength names plus set and rep-range cues; Plyometrics names plus set, reps-shown and each-leg; Calisthenics names; Basketball section and drill names; stretch phase files; Yoga names plus side files; run, interval and Fitness Test events. Changing values stay visual.
- useCoach exposes cue and sequence instead of arbitrary say text. Direct speak calls are removed from production screens. Generated TTS files, package and native registration are removed after coverage is zero.
- Settings keeps the voice boolean as Recorded coach On or Off and beeps separately. The old voiceURI is accepted in saved settings but ignored.
- RECORDED_COACH_READY is true only with 312 files and zero uncovered production speech callsites.

### Race-track sign-in (Requirement 8)

- public/login-track.svg is a full-viewport perspective track: navy trapezoid, mint lane markings, coral start line and white outer field. AuthScreen renders it as an aria-hidden background layer, with object-fit cover and a fixed center-bottom focal point.
- The existing full wordmark appears above an auth-card surface. The card uses white with high opacity, border and a light shadow; inputs and buttons keep Fresh theme variables.
- Responsive CSS reduces wordmark and card gaps at 375x667. The SVG never animates and is not used after authentication.

### Physical Fitness Test and exclusions (Requirements 9 and 10)

- New Programs always use the before-week-1 pre-test path. The Setup removes the test-timing choice. The existing program builder keeps pre and post placement and renames the 26-week mid-test user-facing label to Benchmark test.
- The Practice test action is removed from Settings and My Program. The runtime type may continue accepting legacy practice records, but they render as Physical Fitness Test and cannot be started.
- Setup AVOID_TYPES keeps the six existing PlanType ids and changes only their visible labels to No lifting, No Plyometrics, No Calisthenics, No Yoga, No Basketball and No running. Summary formatting uses the labels rather than raw ids.

- During Push-ups and Sit-ups, FitnessTest keeps the wall-clock event and spoken countdown but removes per-rep tap actions from the UI. The confirm phase starts with a blank numeric input labeled How many reps did you complete, validates 0 through 300, and dispatches the existing confirm action so records and scoring formats stay unchanged.

### Protected countdown sequences (Requirement 11)

- The recorded player distinguishes interrupting sequences from protected countdown sequences. A protected sequence owns one generation and advances only from each Audio ended event; its members never supersede one another. External cues and stop still invalidate it.
- Timed workout starts use number 3, number 2, number 1, go as one sequence. Fitness Test active phases start one sequence at ten seconds remaining with number 10 through number 1 and stop. Interval transitions start one sequence at three seconds remaining and include the next segment cue. Per-tick effects update visuals and beeps but do not start separate recorded clips.

