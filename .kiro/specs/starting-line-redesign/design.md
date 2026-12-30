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
- Assets made from the Logo PNG (trimmed of white margins): `public/logo.png` (full Logo, 3x for a 240-point width), `public/track-mark.png`; app icon set (1024 and the sizes in `AppIcon.appiconset`) from the Track_Mark centered on mint `#E7F7F5` with no alpha; `Splash.imageset` with the Track_Mark on white; `favicon.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` from the Track_Mark.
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
