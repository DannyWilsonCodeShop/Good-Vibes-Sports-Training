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
    { "id": 5, "tasks": ["4.1"] }
  ]
}
```
