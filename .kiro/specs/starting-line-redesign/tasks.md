# Implementation Plan: Starting Line Redesign

## Overview

Theme and logo first (so every screen picks up the new look), then the rename, then the new Home, then the 8-step Setup, then checks and ship. Engines, data and AWS are unchanged.

## Tasks

- [x] 1. New look
  - [x] 1.1 Fresh_Palette in the theme variables (`styles.css`, `theme.ts`, mapped legacy variables), status bar style, contrast unit test; logo and Track_Mark assets from the logo PNG (trimmed, 3x), iPhone app icon set and splash, web icons and manifest colors; Logo in the sign-in screen header; browser check of a workout screen, Settings and sign-in at 390x844 and 375x667
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_
  - [x] 1.2 Rename to Starting Line in every user-facing place (display name, app name, web title and manifest, pages, notifications, Lock Screen labels, permission texts, voice lines, export names, README) with `BRAND_NAME`; internal ids unchanged; extend `brand.test.ts` with the old names
    - _Requirements: 1.1, 1.2, 1.3, 1.4_

- [x] 2. Home as the plan on a track
  - [x] 2.1 `screens/HomeTrack.tsx` with pure helpers (`greetingFor`, `programProgress`, today state), the week track, today's card with Start, rest day, done for today, no Program card, "Do something else today" type picker; three tabs (Today, My plan, Settings) with progress and badges under My plan; remove the wheel, badge strip and dashboard from Home; unit tests and a browser check at 390x844 and 375x667 with 3, 5 and 7 items
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10_
  - [x] 2.2 Write property test for the Home card
    - **Property 2: Home shows the right card**
    - **Validates: Requirements 3.2, 3.4, 3.5**

- [x] 3. The 8-step setup
  - [x] 3.1 `screens/Setup.tsx` and `setupSteps.ts`: welcome, the 8 steps with `StepFrame` and `ChoiceCard`, sheets for per-day reminders and the start date, the plan-ready screen with Edit links and Start my plan, same answers and Program build as today, resume mapping from old Coach steps; voice, Health, Spotify, photos and the note removed from setup (photos asked at the first check-in); every entry point opens Setup; remove the chat Coach screen; unit tests and a browser check at 390x844 and 375x667
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 4.11, 5.1, 5.2_
  - [x] 3.2 Write property test for resuming setup
    - **Property 1: Old step ids always resume**
    - **Validates: Requirements 4.9**

- [x] 4. Ship
  - [x] 4.1 Check, deploy, sync iOS, update the Documents copy, commit and push
    - _Requirements: 1.1, 2.2, 5.3_

- [x] 5. Recorded coach foundation
  - [x] 5.1 Validate and convert Batch 1, add the typed 66-cue manifest, recorded audio player with flush, stop, ducking and next-cue preload, Settings preview, missing-file fallback and coverage/size/startup tests; keep production workouts on one generated voice and do not deploy
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9_

- [x] 6. Complete recorded coach
  - [x] 6.1 Validate and convert Batches 2 through 7; expand the manifest to 312 cues; add ordered cue sequences and map every Strength, Plyometrics, Calisthenics, Basketball, stretch, Yoga, run, interval and Fitness Test speech event; keep dynamic values visual; replace the voice picker with recorded coach On or Off; remove generated text-to-speech code, package and patch; set readiness true only at zero uncovered call sites; unit, coverage, size and browser tests
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9_
  - [x] 6.2 Typecheck, all tests, production build, iOS sync and Release build, browser checks, sync the Documents copy for physical-iPhone testing; do not deploy, commit or push
    - _Requirements: 7.10_

- [x] 7. Wordmark app icon
  - [x] 7.1 Build an opaque 1024-pixel iPhone app icon from only the Starting Line words, no track, stacked for thumbnail readability on mint; compile the asset catalog and inspect thumbnail-size renders; do not deploy, commit or push
    - _Requirements: 2.2_
  - [x] 7.2 Add the locally bundled perspective race-track SVG behind the sign-in flow, with the wordmark and readable translucent card; browser checks for all auth states at both phone sizes, sync Documents and build iOS Release; do not deploy, commit or push
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6_

- [x] 8. Physical Fitness Test and clearer exclusions
  - [x] 8.1 Remove every Practice test entry point; use Physical Fitness Test with Pre-test before week 1, Post-test at the end and Benchmark at week 13 for 26-week Programs; keep legacy records readable; remove the Setup test-timing choice; change leave-out pills and summary to the six No labels; unit/property tests and browser checks; sync Documents but do not deploy, commit or push
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 10.1, 10.2, 10.3, 11.1, 11.2, 11.3, 11.4, 11.5_

- [x] 9. One locked coach voice
  - [x] 9.1 Repeatable Polly generation script (generative Matthew, en-US) from voice-scripts.json for all 312 cues, trim and loudness-match, convert to 48 kHz mono AAC M4A in the existing folders and names, update the build report and size checks, tests for script coverage and failure safety, rebuild, iOS sync and Release build; do not deploy, commit or push
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6_

- [x] 10. Teal glow app icon
  - [x] 10.1 Regenerate the iPhone app icon as option A: teal gradient (light teal top to deep teal bottom) with a soft top highlight, the original STARTING LINE letters recolored white with a navy outline and a soft drop shadow, stacked, and a short coral bar under LINE; opaque 1024 px; update the icon script and its tests; previews at 180, 120, 60 and 40 px; iOS Release build
    - _Requirements: 2.2_

## Notes

- Property tests use fast-check with at least 100 runs, tagged `// Feature: starting-line-redesign, Property N`.
- The app icon, splash, display name and Lock Screen labels need a check on the iPhone after building from Xcode.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["2.1"] },
    { "id": 3, "tasks": ["2.2", "3.1"] },
    { "id": 4, "tasks": ["3.2"] },
    { "id": 5, "tasks": ["4.1"] },
    { "id": 6, "tasks": ["5.1"] },
    { "id": 7, "tasks": ["6.1"] },
    { "id": 8, "tasks": ["6.2"] },
    { "id": 9, "tasks": ["7.1"] },
    { "id": 10, "tasks": ["7.2"] },
    { "id": 11, "tasks": ["8.1"] },
    { "id": 12, "tasks": ["9.1"] },
    { "id": 13, "tasks": ["10.1"] }
  ]
}
```
