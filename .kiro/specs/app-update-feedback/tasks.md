# Implementation Plan: App Update Feedback

## Overview

Build the field-testing update list in small, testable steps. Pure engine and coach logic comes first, with property-based tests. The Wizard, Home, Settings, the Setup_Wizard and the native iPhone pieces come next, then the logo and palette, browser checks and a deploy. TypeScript (React + Vite app), Swift (Capacitor plugins), and AWS CDK for the Cognito attribute change.

## Tasks

- [x] 1. Groundwork logic (already written, unit-tested)
  - [x] 1.1 Stretch phase timing `stretchAt` (10/30/5/30 s) in `screens/StretchGuide.tsx`
    - _Requirements: 1.1, 1.2, 1.3, 1.4_
  - [x] 1.2 Warm-up helpers `needsWarmup`, `logWarmup`, `warmupWeight`
    - _Requirements: 2.1, 2.2, 2.4_
  - [x] 1.3 Level-up helpers `bestWorkingWeight`, `levelUpFor`
    - _Requirements: 11.1, 11.3_
  - [x] 1.4 Greeting, encouragement and setup/warm-up/level-up phrases
    - _Requirements: 8.4, 8.5, 8.6, 3.4, 11.2_
  - [x] 1.5 Server validation for `BODYWT#` keys
    - _Requirements: 12.5_

- [x] 2. Engine additions
  - [x] 2.1 Add `engine/breaks.ts` with `breakAfterLog` (none / rest / setup 120 s / program 120 s)
    - _Requirements: 3.1_
  - [x] 2.2 Write property test for break kind
    - **Property 5: Break kind**
    - **Validates: Requirements 3.1**
  - [x] 2.3 Add `skippedAt` and order skipped items by skip time in `currentIndex` / `upcoming`
    - _Requirements: 10.1, 10.2, 10.4_
  - [x] 2.4 Write property tests for the skip queue
    - **Property 6: Skipped items return at the end, in skip order**
    - **Property 7: Nothing is lost until skipped twice**
    - **Validates: Requirements 10.1, 10.2, 10.4**
  - [x] 2.5 Add `needsWeighIn` and the body-weight model, plus store fields `bodyWeights`, `saveBodyWeight`, `deleteBodyWeight`, `voiceURI`, `setupDone`, `profile`
    - _Requirements: 12.1, 12.2, 12.4, 12.5, 4.3, 13.4, 8.3_
  - [x] 2.6 Write property tests for warm-up, level-up, weigh-in, encouragement and stretch phases
    - **Property 1: Stretch phases follow 10 / 30 / 5 / 30**
    - **Property 2: Warm-up step only for unstarted weighted strength items**
    - **Property 3: Warm-up weight is about half, on the plate step**
    - **Property 4: Warm-up sets never change suggestions, records or counts**
    - **Property 8: Level-up rule**
    - **Property 9: At most one level-up per exercise per workout**
    - **Property 10: Weigh-in reminder**
    - **Property 11: Encouragement is always neutral**
    - **Validates: Requirements 1.1-1.4, 2.1, 2.2, 2.4, 11.1, 11.3, 11.5, 12.2, 8.5, 8.7**
  - [x] 2.7 CSV export: warm-up rows (`set = W`) and body-weight rows; JSON backup includes `bodyWeights`
    - _Requirements: 2.5, 12.5_

- [x] 3. Checkpoint: all unit and property tests pass

- [x] 4. Workout screen
  - [x] 4.1 Warm-up step UI (pre-filled about 50% × 10, Log warm-up, Skip warm-up, "doesn't count")
    - _Requirements: 2.1, 2.2, 2.3, 2.6_
  - [x] 4.2 Setup pause panel ("Get set up", next exercise picture and name, weight to load, +30 s, Start now), coach line, Lock Screen title
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_
  - [x] 4.3 Level-up overlay (gold, about 2 s), coach line, once per exercise; summary "Level ups" section
    - _Requirements: 11.1, 11.2, 11.4, 11.5_
  - [x] 4.4 "Skipped earlier" badge on returning exercises
    - _Requirements: 10.3_
  - [x] 4.5 Guided stretch uses the new timing and cues (wire `StretchGuide`)
    - _Requirements: 1.5, 1.6, 1.7_
  - [x] 4.6 Coach greets by first name at start and finish (`startGreeting`, `finishGreeting`)
    - _Requirements: 8.6_

- [x] 5. Home, unfinished workout, body weight
  - [x] 5.1 Home greeting and encouragement lines (gold), weekly weigh-in reminder card
    - _Requirements: 8.4, 8.5, 12.2_
  - [x] 5.2 Active workout card with Resume, Finish and save, Discard (confirm); sheet when starting a new workout while one is active
    - _Requirements: 9.1, 9.2, 9.3, 9.4_
  - [x] 5.3 Body-weight log sheet, and a Progress "Body" tab with dated graph, list and delete
    - _Requirements: 12.1, 12.3, 12.4, 12.6_

- [x] 6. Names and accounts
  - [x] 6.1 CDK: Cognito `given_name` and `family_name` standard attributes (optional, mutable); deploy
    - _Requirements: 8.1_
  - [x] 6.2 Sign-up form with separate First and Last name; `User.firstName` / `lastName`; `updateProfile` via `UpdateUserAttributes`, saved to settings too
    - _Requirements: 8.1, 8.3_
  - [x] 6.3 Settings: edit first and last name, Run setup again
    - _Requirements: 8.3, 13.5_

- [x] 7. Setup wizard
  - [x] 7.1 `screens/SetupWizard.tsx`: steps for Name, Units, Strength goal, Weekly goal, Body weight (optional), Coach voice (picker, voice on/off, beeps), Apple Health (iPhone, optional), Spotify (optional), Done; Back, Next and Skip; one screen per step
    - _Requirements: 13.2, 13.3, 13.6_
  - [x] 7.2 Show before Home when `!setupDone`; name step only for existing users missing a first name; save on finish; resume mid-way
    - _Requirements: 13.1, 13.4, 8.2_

- [x] 8. Voice choice
  - [x] 8.1 `coach/voices.ts` with `listVoices` and `englishVoices`; `speak()` uses the saved `voiceURI`, falling back to the default
    - _Requirements: 4.1, 4.3, 4.4_
  - [x] 8.2 Write property test for the English voice filter
    - **Property 12: English voice filter**
    - **Validates: Requirements 4.1**
  - [x] 8.3 Voice picker (Settings and Setup_Wizard) with sample playback and the Enhanced/Premium how-to
    - _Requirements: 4.2, 4.5_

- [x] 9. iPhone native fixes
  - [x] 9.1 Shake-to-undo off (`applicationSupportsShakeToEdit = false`)
    - _Requirements: 5.1, 5.2_
  - [x] 9.2 `VybeAudio` plugin (`duck` / `unduck`); audio session inactive until the coach speaks; `speak()` ducks, speaks, then unducks (reference-counted)
    - _Requirements: 7.1, 7.2, 7.3, 7.4_
  - [x] 9.3 Live Activity and widget colors from the palette
    - _Requirements: 14.7_

- [x] 10. Spotify
  - [x] 10.1 `play()`: on 404, list devices and transfer playback to the phone; if no devices, return `needsApp`; map error statuses to messages
    - _Requirements: 6.1, 6.3_
  - [x] 10.2 MusicBar: show messages and an Open Spotify button; retry when the app returns
    - _Requirements: 6.2_
  - [x] 10.3 Unit tests for `play()` with mocked fetch
    - _Requirements: 6.1, 6.2, 6.3_

- [x] 11. Palette and logo
  - [x] 11.1 Named palette in `styles.css` (lavender accent text, gold achievements, gold tint); replace hard-coded colors in `.tsx`
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5_
  - [x] 11.2 Write property test for palette contrast
    - **Property 13: Palette text contrast**
    - **Validates: Requirements 14.6**
  - [x] 11.3 Vintage varsity logo assets (done by script) and launch screen height 109 pt
    - _Requirements: 15.1, 15.2, 15.3, 15.4_

- [x] 13. Basketball open play
  - [x] 13.1 `engine/openplay.ts` timer model (`startBreak`, `endBreak`, `finish`, `playMs`, `breakMs`, `onBreak`) and the `openPlay` field and `mode: 'openplay'` on `Session`
    - _Requirements: 16.4, 16.5, 16.7_
  - [x] 13.2 Write property test for open play time
    - **Property 14: Open play time excludes breaks**
    - **Validates: Requirements 16.4, 16.5**
  - [x] 13.3 `screens/OpenPlay.tsx`: focus question, play clock with Break/Resume and Finish, notes question, coach lines, Lock Screen title; Basketball offers "Open play"; works as the Active_Workout; history and Summary show it
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.6, 16.8, 16.9, 16.10_
  - [x] 13.4 CSV row for open play (play and break minutes, focus, notes) with a unit test
    - _Requirements: 16.7_

- [x] 12. Final checkpoint
  - [x] 12.1 Type check, all tests, browser runs at 390×844 and 375×667 (no scrolling), iOS build
  - [x] 12.2 Deploy the web app and infra, sync iOS, commit and push

- [x] 14. Streaks and badges
  - [x] 14.1 `engine/awards.ts`: `dayStreak`, `weekStreak`, `goalStreak`, `BADGES`, `earnedBadges`, `newBadges`, with unit tests for each badge group
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.9_
  - [x] 14.2 Write property tests for streaks and badges
    - **Property 15: Day streak matches a brute-force count**
    - **Property 16: Badges are never lost**
    - **Property 17: Badge thresholds**
    - **Validates: Requirements 17.1, 17.2, 17.3, 17.4, 17.5**
  - [x] 14.3 Home streak row, `screens/Awards.tsx`, Summary "New badge" section and coach line, Progress streak uses `goalStreak`
    - _Requirements: 17.6, 17.7, 17.8_
  - [x] 14.4 Check, deploy, sync iOS, commit and push
    - _Requirements: 17.7, 17.8_

- [x] 15. Home and polish round
  - [x] 15.1 `components/Icons.tsx` outlined SVG icon set; tab bar uses it
    - _Requirements: 18.1_
  - [x] 15.2 Settings: remove the JSON backup export (keep CSV)
    - _Requirements: 18.2_
  - [x] 15.3 Setup wizard: logo never cut off at the top; name step with one First name field
    - _Requirements: 18.3, 18.4_
  - [x] 15.4 Voices: allow-list (Tessa, Daniel, Karen, Moira, Rishi, Samantha), Tessa default, `allowedVoices`, `resolveVoice`; picker uses them; update the Property 12 test
    - _Requirements: 18.5, 18.6_
  - [x] 15.5 Write property test for allowed voices and default
    - **Property 18: Allowed voices and default**
    - **Validates: Requirements 18.5, 18.6**
  - [x] 15.6 `engine/upnext.ts` (`upNext`, `weekDays`) with unit tests
    - _Requirements: 18.9, 18.10_
  - [x] 15.7 Write property test for the up next suggestion
    - **Property 19: Up next suggestion**
    - **Validates: Requirements 18.10**
  - [x] 15.8 Basketball choice screen with two equal options, Skill development drills and Open play
    - _Requirements: 18.8, 18.1_
  - [x] 15.9 Home layout B (Up next card, Or train tiles, week strip, streak only above zero, trophy to Awards, active workout card, weigh-in row); one screen at both sizes in every state
    - _Requirements: 18.7, 18.9, 18.11, 18.12, 18.1_
  - [x] 15.10 Check, deploy, sync iOS, commit and push
    - _Requirements: 18.12_

- [x] 16. Simpler strength start
  - [x] 16.1 `StrengthSetup.tsx`: Today card first with Start; goal as one line with Change opening a goal sheet; keep day Change and plan Edit
    - _Requirements: 19.1, 19.2, 19.3, 19.4, 19.5_
  - [x] 16.2 Check, deploy, sync iOS, commit and push
    - _Requirements: 19.5_

- [x] 17. Running and open play pictures
  - [x] 17.1 Add the two pictures to `public/exercises`, single-picture support in `ExerciseArt`, and show them on the Warm up run step, Run setup and Open play screens; check, deploy, sync iOS, commit and push
    - _Requirements: 20.1, 20.2, 20.3, 20.4_

- [x] 18. Calisthenics and mobility
  - [x] 18.1 `data/calisthenics.ts` (drills, 35 exercises with focus, why, how, tips), the `calisthenics` training type, `engine/calisthenics.ts` session builder and rotation, badges, up next, CSV; unit tests
    - _Requirements: 21.1, 21.3, 21.4, 21.5, 21.8, 21.9, 21.10, 21.12, 21.13_
  - [x] 18.2 Write property test for the session builder
    - **Property 20: Calisthenics session builder**
    - **Validates: Requirements 21.3, 21.4, 21.5**
  - [x] 18.3 `components/InfoSheet.tsx`, `screens/CalisthenicsSetup.tsx` with drill cards and "i" info, Home tile and routing
    - _Requirements: 21.1, 21.2, 21.3, 21.7, 21.9, 21.14_
  - [x] 18.4 Workout screen: reps dial, cadence badge, exercise "i" info, guided Recovery Drill, missing-picture fallback; Summary and Progress "Cali" list
    - _Requirements: 21.5, 21.6, 21.7, 21.8, 21.11, 21.13, 21.14_
  - [x] 18.5 Check that `calisthenics-images.md` matches the exercise art keys in the data file
    - _Requirements: 21.15_
  - [x] 18.6 Check, deploy, sync iOS, commit and push
    - _Requirements: 21.14_

- [x] 19. Yoga
  - [x] 19.1 `data/yoga.ts` (46 poses with info, `FULL_FLOW` about 90 min, `SHORT_FLOW` about 30 min), the `yoga` training type and icon, `engine/yoga.ts` (`stepSeconds`, `flowSeconds`, `yogaAt`, `buildYogaSession`, pause, skip, `elapsedMs`), badges, export; unit tests
    - _Requirements: 22.1, 22.3, 22.4, 22.5, 22.10, 22.11, 22.13, 22.14, 22.16, 22.17, 22.18_
  - [x] 19.2 Write property test for the yoga timeline
    - **Property 21: Yoga timeline**
    - **Validates: Requirements 22.7, 22.10**
  - [x] 19.3 `screens/YogaSetup.tsx` (Full flow and Short flow cards with "i"), `SingleArt` support for `yoga-` pictures, App routing
    - _Requirements: 22.2, 22.12, 22.15_
  - [x] 19.4 `screens/YogaPlayer.tsx` (picture, side, countdown, next pose, pause, skip, "i", coach cues, Lock Screen), Summary, Progress "Yoga" view with a scrolling view selector
    - _Requirements: 22.6, 22.7, 22.8, 22.9, 22.10, 22.11, 22.12, 22.13, 23.7_
  - [x] 19.5 Skipped poses: time spent excludes skipped time, and skipped poses are not counted as completed (Summary, Progress, export, badges)
    - _Requirements: 22.13, 22.14_

- [x] 20. Home with six equal types, and fixed Calisthenics workout
  - [x] 20.1 Calisthenics "Today" screen: Preparation, next Conditioning, Recovery, no selection, "i" on each row
    - _Requirements: 24.1, 24.2, 24.3, 24.4, 24.5, 24.6_
  - [x] 20.2 Home wheel with photo cards: `engine/wheel.ts`, `components/TypeWheel.tsx` (photo cards from `public/categories`, drag, glide and snap, tap, Previous and Next, keys, dots, reduced motion, photo fallback), slim week card, active workout card replaces the week card; remove `upNext` and its tests
    - _Requirements: 23.1, 23.2, 23.3, 23.4, 23.5, 23.6, 23.8, 23.9, 23.10_
  - [x] 20.3 Write property test for the wheel position
    - **Property 22: Wheel position**
    - **Validates: Requirements 23.1, 23.3**
  - [x] 20.4 Check, deploy, sync iOS, commit and push
    - _Requirements: 23.8, 24.6_

- [x] 21. Warm cream light theme
  - [x] 21.1 New palette in `theme.ts` and `styles.css` variables, logo chip, status bar, web theme color, manifest and web view background; update the palette contrast test
    - _Requirements: 25.1, 25.2, 25.3, 25.4, 25.5, 25.6, 25.7, 25.8_
  - [x] 21.2 Visual pass on every screen at both phone sizes: fix text on gold and orange, badges, charts, overlays, sheets, tab bar, wizard, awards, yoga, calisthenics and open play; no layout changes
    - _Requirements: 25.3, 25.8, 25.9_
  - [x] 21.3 Check, deploy, sync iOS, commit and push
    - _Requirements: 25.9_

- [x] 22. Home dashboard under the wheel
  - [x] 22.1 `engine/dashboard.ts` (`lastWorkout`, `weekSummary`, `nextBadge`, label helpers) with unit tests
    - _Requirements: 26.1, 26.3, 26.5, 26.6_
  - [x] 22.2 Write property test for the next badge
    - **Property 23: Next badge**
    - **Validates: Requirements 26.5**
  - [x] 22.3 `components/HomeDashboard.tsx` (Last workout card with Start again, Your week tiles and dots, Next badge strip, weigh-in row, active workout card), compose in `TrainHome`, `initialDay` for Strength, smaller wheel, fit at both phone sizes
    - _Requirements: 26.1, 26.2, 26.3, 26.4, 26.5, 26.6, 26.7, 26.8, 26.9, 26.10_
  - [x] 22.4 Check, deploy, sync iOS, commit and push
    - _Requirements: 26.9_

- [x] 23. Running and movement drills
  - [x] 23.1 Data and engine: Hip Stability Drill, Military Movement Drills 1 and 2 in `data/calisthenics.ts` with info text, builder order with the new drills, picture list update, unit tests
    - _Requirements: 27.1, 27.4, 27.5, 27.6, 27.7_
  - [x] 23.2 Screens: Run start "Running drills" card, Calisthenics Today "Add running drills" switch, Wizard support for Done-with-distance steps, Summary and Progress; update the Property 20 test for the new drills
    - _Requirements: 27.2, 27.3, 27.4, 27.5, 27.6, 27.8_
  - [x] 23.3 Check, deploy, sync iOS, commit and push
    - _Requirements: 27.8_

## Notes

- Property tests use fast-check with at least 100 runs, tagged `// Feature: app-update-feedback, Property N`.
- Items marked for "on the iPhone" in the design's testing strategy (Spotify volume, shake, voices, Lock Screen) need a manual check on a device.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["2.1", "2.3", "2.5", "8.1", "9.1", "10.1", "11.1", "11.3", "6.1"] },
    { "id": 1, "tasks": ["2.2", "2.4", "2.6", "2.7", "8.2", "10.3", "11.2", "6.2", "9.2", "9.3"] },
    { "id": 2, "tasks": ["3"] },
    { "id": 3, "tasks": ["4.1", "4.2", "4.3", "4.4", "4.5", "4.6", "5.1", "5.2", "5.3", "8.3", "10.2", "6.3"] },
    { "id": 4, "tasks": ["7.1", "13.1"] },
    { "id": 5, "tasks": ["7.2", "13.2", "13.4"] },
    { "id": 6, "tasks": ["13.3"] },
    { "id": 7, "tasks": ["12.1"] },
    { "id": 8, "tasks": ["12.2"] },
    { "id": 9, "tasks": ["14.1"] },
    { "id": 10, "tasks": ["14.2", "14.3"] },
    { "id": 11, "tasks": ["14.4"] },
    { "id": 12, "tasks": ["15.1", "15.2", "15.3", "15.4", "15.6"] },
    { "id": 13, "tasks": ["15.5", "15.7", "15.8"] },
    { "id": 14, "tasks": ["15.9"] },
    { "id": 15, "tasks": ["15.10"] },
    { "id": 16, "tasks": ["16.1"] },
    { "id": 17, "tasks": ["16.2"] },
    { "id": 18, "tasks": ["17.1"] },
    { "id": 19, "tasks": ["18.1"] },
    { "id": 20, "tasks": ["18.2", "18.3", "18.5"] },
    { "id": 21, "tasks": ["18.4"] },
    { "id": 22, "tasks": ["18.6"] },
    { "id": 23, "tasks": ["19.1"] },
    { "id": 24, "tasks": ["19.2", "19.3", "20.1"] },
    { "id": 25, "tasks": ["19.4"] },
    { "id": 26, "tasks": ["20.2", "19.5"] },
    { "id": 27, "tasks": ["20.3"] },
    { "id": 28, "tasks": ["20.4"] },
    { "id": 29, "tasks": ["21.1"] },
    { "id": 30, "tasks": ["21.2"] },
    { "id": 31, "tasks": ["21.3"] },
    { "id": 32, "tasks": ["22.1"] },
    { "id": 33, "tasks": ["22.2", "22.3"] },
    { "id": 34, "tasks": ["22.4"] },
    { "id": 35, "tasks": ["23.1"] },
    { "id": 36, "tasks": ["23.2"] },
    { "id": 37, "tasks": ["23.3"] }
  ]
}
```
