# Design Document

## Overview

This update builds on the existing VYBE Sports stack: a React + TypeScript (Vite) app wrapped by Capacitor for iPhone, local-first storage that syncs to DynamoDB through an HTTP API + Lambda, and Cognito sign-in. Most changes live in the app's pure engine modules (testable without a device) and the workout Wizard screen. A few need native iPhone code: the audio session (Spotify volume), shake-to-undo, and voice selection.

Some groundwork is already written and unit-tested but not yet wired into screens or committed:
- Stretch phase timing (`stretchAt`, 10/30/5/30 s) in `screens/StretchGuide.tsx`.
- Warm-up helpers `needsWarmup`, `logWarmup` (`engine/wizard.ts`) and `warmupWeight` (`engine/session.ts`).
- Level-up helpers `bestWorkingWeight`, `levelUpFor` (`engine/session.ts`).
- Greeting and encouragement lines (`coach/greeting.ts`) and setup/warm-up/level-up phrases (`coach/phrases.ts`).
- Server validation for `BODYWT#` keys (`infra/lambda/validate.ts`).

## Architecture

```mermaid
flowchart LR
  subgraph App[React app]
    Setup[Setup Wizard] --> Store
    Home[Home: greeting, encouragement,\nactive workout, weight reminder] --> Store
    Wizard[Workout Wizard] --> Engine[engine/*\nwizard, session, breaks]
    Wizard --> Coach[coach/*\nphrases, greeting, audio]
    Settings --> Store
    Store[store.ts\nlocal-first + outbox]
    Theme[theme.css\nnamed palette]
  end
  Coach --> TTS[TextToSpeech plugin\n+ voice index]
  Coach --> Audio[VybeAudio plugin\nduck / unduck]
  Music[music/spotify.ts] --> SpotifyAPI[Spotify Web API]
  Store --> API[HTTP API + Lambda] --> DDB[(DynamoDB)]
  Auth[aws/auth.ts] --> Cognito[(Cognito:\ngiven_name, family_name)]
```

## Components and Interfaces

### 1. Guided stretch (Req 1)
- `STRETCH_PHASES` = ready 10 s, hold side 1 30 s, switch 5 s, hold side 2 30 s (constants in `data/exercises.ts`).
- `stretchAt(elapsedSec) -> { index, left, frac }` (pure). `StretchGuide` renders the phase and fires each cue once (position, switch, last-3-second ticks, done), then calls `onDone`.
- The same component serves warm-up stretches and cool-down copies (`key~cool`).

### 2. Warm-up set (Req 2)
- Data: `SessionItem.warmup?: LoggedSet`. Kept separate from `sets`, so `setsLeft`, `startFor`, `bestSet`, `exerciseEntries`, PRs and level-ups never see it.
- `needsWarmup(session, item)`: strength, weighted, no working sets, no warm-up yet.
- Wizard step: when `needsWarmup` is true, show a "Warm-up set · doesn't count" variant. Weight is pre-filled with `warmupWeight(suggestedWorking, unit)` (≈50%, plate step), with 10 reps. Baseline (no suggestion) shows an empty weight with "Pick a light weight". **Log warm-up** calls `logWarmup`. **Skip warm-up** sets `warmup = { weight: 0, reps: 0, at }` so it is marked handled, then moves on to the first working set.
- No break after the warm-up. The working set follows right away.
- CSV: one extra row per warm-up with `set = "W"` and `status = "warm-up"`.

### 3. Breaks: rest vs setup pause (Req 3)
New pure function in `engine/breaks.ts`:

```ts
type BreakKind = 'none' | 'rest' | 'setup' | 'program';
function breakAfterLog(session, prevIdx, nextIdx, settings): { kind: BreakKind; sec: number }
```
- Plyometrics, same exercise → `program`, 120 s (unchanged).
- Strength, same weighted exercise → `rest`, `settings.restSec` (default 90).
- Strength, the exercise changes and the next item is a weighted or bodyweight strength exercise → `setup`, 120 s.
- Check items (warm-up run, stretches) and the end of the workout → `none`.

`Session.rest` gains `setup?: boolean`. During a setup pause, the Wizard shows a **Get set up** panel instead of the compact rest bar:
- The next exercise's name and picture.
- **Load:** the warm-up weight if a warm-up is pending, otherwise the suggested working weight. Barbell exercises also show the weight per side.
- **+30 s** and **Start now** buttons.

The coach says `setupPhrase(name, weight, unit, warmupPending)`. The Lock Screen timer shows mode `rest` with the title "Get set up". The existing reminder notification fires when the pause ends.

### 4. Voice choice (Req 4)
- `coach/voices.ts`:
  - `listVoices()`: native `TextToSpeech.getSupportedVoices()`, or `speechSynthesis.getVoices()` on the web.
  - `englishVoices(voices)` (pure): keeps `lang` starting with `en`, de-duplicates, and sorts Premium/Enhanced first, then by name.
- Settings stores `voiceURI?: string`. On iPhone, `speak()` finds the voice index by `voiceURI` in the current list and passes `voice: index`. If it's missing, it falls back to the default en-US voice. On the web, it sets `utterance.voice`.
- Picker UI (Settings and Setup_Wizard): a list of voices with a ▶ sample ("Hi, I'm your VYBE coach."), plus a short how-to: iPhone Settings → Accessibility → Spoken Content → Voices.

### 5. Shake-to-undo (Req 5)
- `AppDelegate.didFinishLaunching`: `application.applicationSupportsShakeToEdit = false`. This only removes the shake gesture. Editing in text fields is unchanged.

### 6. Spotify play when idle (Req 6)
`music/spotify.ts` `play()`:
1. `PUT /me/player/play`. If 204, done.
2. If 404 (no active device): `GET /me/player/devices`. Pick the active device, else the one with `type = Smartphone`, else the first. Then `PUT /me/player` with `{ device_ids: [id], play: true }`.
3. If no devices are listed (the Spotify app is asleep): return `{ needsApp: true }`. MusicBar shows "Open Spotify" with a button to `spotify:` (native, via the App plugin's `openUrl`, or `window.open` on the web). After the user returns to the app, it retries once.
4. Any other status maps to a short message (403 Premium, 401 reconnect, 429 busy).

`control()` returns `{ ok: true } | { ok: false; message; needsApp? }` instead of a bare string.

### 7. Volume ducking only while speaking (Req 7)
Root cause: the app's audio session is active the whole time it's open, and the speech plugin keeps it active. That is why Spotify stays lowered.
- AppDelegate: category `.playback`, mode `.spokenAudio`, options `[.mixWithOthers]`. The session stays **inactive** until the coach speaks.
- New native plugin `VybeAudio` (in `CapacitorView.swift`):
  - `duck()`: sets options `[.mixWithOthers, .duckOthers]` and activates the session.
  - `unduck()`: deactivates with `.notifyOthersOnDeactivation`, then resets options to `[.mixWithOthers]`.
- `coach/audio.ts` `speak()`: `await VybeAudio.duck()` → `TextToSpeech.speak()` (which resolves when speech ends) → `VybeAudio.unduck()`. The duck is reference-counted, so overlapping lines don't unduck early, with a 400 ms grace period.
- Beeps use Web Audio inside the WKWebView. They are short and play under the same session rules.

### 8. Names, greeting, encouragement (Req 8)
- Cognito standard attributes `given_name` and `family_name` (mutable, optional). CDK: add them to `standardAttributes`. The existing `name` attribute is kept and set to "First Last" for compatibility.
- Sign-up form: separate First name and Last name fields.
- `User` gains `firstName` and `lastName`, read from the ID token. If they're missing, the app falls back to the first word of `name`.
- Profile edits: Cognito `UpdateUserAttributes` (access token), then a token refresh. Names are also stored in `SETTINGS.profile` so they work offline.
- Home header: `greeting(firstName, now)` plus `encouragement(thisWeek, streak)`. Both are pure and use only workout-count wording.
- Coach: `startGreeting(firstName)` before the start phrase, and `finishGreeting(firstName, count, goal)` replaces `finishPhrase`.
- A missing first name for an existing user triggers the Setup_Wizard's name step once (Req 8.2).

### 9. Unfinished workout (Req 9)
- Home's active card: **Resume**, **Finish and save**, **Discard**. Discard asks for confirmation.
- Tapping a training type while `active` exists opens a sheet with the same three choices, labeled "Discard and start new" so the chosen setup opens afterward.
- Finish and save uses the existing `finishActive()`, which saves the logged sets and drops unlogged items from the record.

### 10. Skipped exercises (Req 10)
The existing queue already moves skipped items to the end, and a second skip drops the item. Changes:
- `SessionItem.skippedAt?: number` records when it was skipped. `upcoming()` and `currentIndex()` order skipped items by `skippedAt`, so they return in the order skipped, not plan order.
- The Wizard shows a "Skipped earlier" badge when `item.skipped`.
- A property-based test over random log and skip sequences (Correctness Properties 6 and 7).

### 11. Level-up (Req 11)
- When a workout starts, cache `prevBest[key] = bestWorkingWeight(history, key, goal, unit)`.
- On each working-set log: `lu = levelUpFor(prevBest[key], set, goal)`. If there's a level-up and the item has no `levelUp` yet, set `item.levelUp = lu`, play the celebration and say `levelUpPhrase`.
- Celebration overlay: about 2 s, with the gold Palette color, "LEVEL UP", the exercise, and "120 → 125 lb". It can't be tapped through accidentally, but doesn't block (it auto-dismisses).
- Summary: a "Level ups" section listing each `item.levelUp`.

### 12. Body weight (Req 12)
- Data: `BodyWeight { id, date (YYYY-MM-DD), weight, unit }`, sort key `BODYWT#<date>#<id>`. The store adds `bodyWeights`, `saveBodyWeight` and `deleteBodyWeight`, using the same outbox sync.
- `needsWeighIn(entries, today)` (pure): true when no entry falls within the last 7 days.
- Home: a reminder card, "Log this week's weight", which opens the log sheet (date + weight). Progress: a new **Body** tab with a dated line graph (converted to the current unit) and a list with delete.
- Exports: the CSV adds a row `training = "Body weight"`, and the JSON backup includes `bodyWeights`.

### 13. Setup wizard (Req 13)
- `screens/SetupWizard.tsx`, one step per screen, fixed height and no scroll. Progress dots, **Back**, **Next**, and **Skip** on optional steps.
- Steps: Name → Units → Strength goal → Weekly goal → Body weight (optional) → Coach voice (picker, voice on/off, beeps) → Apple Health (iPhone only, optional) → Spotify (optional) → Done.
- On finish it writes Settings (`setupDone: true`, plus the choices), the profile names (Cognito and settings), and an optional first body-weight entry.
- Shown when `!settings.setupDone`. Existing users who are missing a name see only the Name step. Settings gets a **Run setup again** option.

### 14. Palette (Req 14)
- `styles.css`, single source:

| Name | Value | Use |
|---|---|---|
| `--bg` | #0f172a | background |
| `--card` | #1e293b | cards |
| `--line` | #334155 | borders |
| `--text` | #f1f5f9 | body text |
| `--muted` | #94a3b8 | secondary text |
| `--accent` | #7d27bd | primary buttons, current step, chart lines |
| `--accent-text` | #d2b7e6 | accent text (replaces #c9a3ea) |
| `--accent-tint` | #2a1340 | selected backgrounds |
| `--done` | #eb8121 | done, gains, PR |
| `--gold` | #d6b481 | achievements: level-up, streak, goal met, greeting |
| `--gold-tint` | #3a2f1d | achievement card background |

- Screen code uses `var(--…)` names only. Inline hex values in `.tsx` are replaced. The Swift widget defines the same five brand colors as constants.
- Contrast (against `--bg`): `--text` 16.3, `--accent-text` ≈ 10.6, `--gold` ≈ 9.4, `--done` ≈ 6.9, `--muted` ≈ 6.9. All pass AA for normal text. White on `--accent` buttons ≈ 7.6.

### 15. Vintage varsity logo (Req 15)
- `app/scripts/make_logo_varsity.py` creates every logo asset from the source PNG:
  - It flood-fills the outer cream from the image edges, so the cream strokes inside the orange outlines stay.
  - It clears the cream holes in the SPORTS letters.
  - It recolors the two purple rule lines to lavender.
- Outputs: `public/logo-dark.png` (900 px wide), the app, home-screen and PWA icons, the favicon (VYBE arc on navy), and the iOS 1024 px app icon. The launch logo is 240 pt wide and 109 pt tall, so `LaunchScreen.storyboard` height changes from 83 to 109.

### 16. Basketball open play (Req 16)
- **Entry:** the Basketball card on Home (and its setup screen) offers two choices: the existing checklist workout and "Open play".
- **Flow (`screens/OpenPlay.tsx`):** Focus question → Playing → (Break ↔ Playing)* → Notes question → Summary.
  - Focus: "What is going to be your focus as you play games today?" A text field (max 200 characters), Start and Skip.
  - Playing: a large elapsed play clock, the focus line, Break and Finish. On a break: a break clock counting up, the play clock frozen, Resume and Finish.
  - Notes: "How did it go with your focus today?" (or "How did it go today?" when no focus was given). A text field, Save and Skip.
- **Timer model (`engine/openplay.ts`, pure, wall-clock based so backgrounding is safe):**
  ```ts
  interface OpenPlay { startedAt: number; breaks: { start: number; end?: number }[]; endedAt?: number; focus?: string; notes?: string }
  startBreak(op, now), endBreak(op, now), finish(op, now)
  playMs(op, now)  // (end ?? now) - startedAt - sum of break lengths (open break counts to now)
  breakMs(op, now)
  onBreak(op)      // last break has no end
  ```
- **Storage:** saved as a `Session` with `type: 'hoops'` and `mode: 'openplay'`, carrying `openPlay` plus `durationSec = playMs / 1000`. It goes through the same session save path, so history, the weekly goal and sync work unchanged. The active Open play is the Active_Workout (Req 9).
- **Coach:** short lines at start ("Open play. Focus: X." or "Open play. Have fun out there."), on break ("Break.") and on resume ("Back to it.").
- **Lock Screen:** the Live Activity title is "Open play" counting up, or "Break" counting up while on a break.
- **Export:** one CSV row per Open play: date, training "Open play", play minutes, break minutes, focus and notes (escaped). The JSON backup includes the session as-is.

### 17. Streaks and badges (Req 17)
- **Pure module `engine/awards.ts`**, computed from history on each render (memoized). Nothing new is stored, so sync and export are unchanged.
  ```ts
  interface Streak { current: number; best: number }
  dayStreak(sessions, now): Streak     // local calendar days with a finished workout
  weekStreak(sessions, now): Streak    // weeks from weekStart() with a finished workout
  goalStreak(stats: WeekStat[]): Streak // reuse weeklyStats(); the current week counts only once met
  interface BadgeDef { id: string; group: string; title: string; need: string }  // need = "Finish 25 workouts"
  BADGES: BadgeDef[]
  earnedBadges(sessions, heights, bodyWeights, unit, now): Map<string, string /* earned ISO date */>
  newBadges(before, after): string[]   // ids in after but not in before
  ```
- **Current-period rule:** if the latest period (today or this week) has no workout yet, the streak is counted up to the previous period, so it doesn't drop to 0 mid-day or mid-week.
- **Earned dates:** walk finished sessions in time order, keep running counters, and stamp each badge the first time its condition becomes true. Because the walk only adds, a badge can't be lost (Req 17.5). Day, week and goal streak badges use the running streak at each session. Run distance uses `Session.run.distanceM` (or the existing run field) converted to miles or km. Open play hours use `durationSec`. Comeback compares each session's start with the previous finished session.
- **Types:** strength = `strength`, plyometrics = `jump`, basketball = `hoops` (camp or open play), run = run sessions, recovery = the recovery/stretch type. Use the existing type ids.
- **Summary:** `finishActive` computes `earnedBadges` before and after the new session. `newBadges` is passed to the Summary, which shows a gold "New badge" section. The coach adds "New badge: X." after the finish greeting, in one utterance.
- **Home:** a compact row of three gold chips ("5 days", "3 weeks", "2 goals"). A zero streak shows muted. Tapping the row opens `screens/Awards.tsx`.
- **Awards screen:** the three streaks with current and best, then badges grouped by `group`. Earned badges are gold with the date. Locked badges are muted with `need`. The list scrolls inside its own box; the page itself doesn't scroll. The existing "N-week streak" on Progress uses `goalStreak`.

### 18. Home and polish round (Req 18)
- **Icons (`components/Icons.tsx`):** inline SVG line icons on a 24×24 grid with `fill="none"`, `stroke="currentColor"` and round caps, so CSS color controls them. The set is `TrainIcon` (stopwatch), `ProgressIcon` (line chart), `SettingsIcon` (sliders), `StrengthIcon` (dumbbell), `PlyoIcon` (arrow up), `BasketballIcon`, `RunIcon`, `FlameIcon`, `TrophyIcon`, `DrillsIcon` (cones) and `OpenPlayIcon` (hoop), shown in the approved Home mock. The active tab is `--accent-text` and inactive tabs are `--muted`.
- **Settings:** remove the JSON backup button. `exportData` stays in the store, unused by the UI.
- **Setup wizard:** the page top padding uses `max(16px, env(safe-area-inset-top))`, and the logo has a fixed height with `object-fit: contain`, so it isn't clipped at the top. The name step has one First name field. Its `saveProfile(first, existingLast)` keeps any existing last name.
- **Voices (`coach/voices.ts`):** `ALLOWED_VOICES = ['Tessa','Daniel','Karen','Moira','Rishi','Samantha']` and `DEFAULT_VOICE = 'Tessa'`. `allowedVoices(list)` keeps English voices whose base name (the name before any " (Enhanced)" or " (Premium)") is in the allow-list, one per name with the best quality kept, in allow-list order. `resolveVoice(saved, list)` returns the saved voice if it is allowed and available, else Tessa, else the first allowed voice, else undefined (device default). The picker lists only `allowedVoices`. On first load, if `voiceURI` is unset, the resolved default is used without saving.
- **Basketball (`screens/HoopsSetup.tsx`):** two equal cards, "Skill development drills" (DrillsIcon, the camp routine) and "Open play" (OpenPlayIcon). Each starts its flow, going through the existing active-workout sheet when needed.
- **Home (`screens/TrainHome.tsx`), layout B:**
  - The header has the small logo, the gold greeting and a trophy button that opens Awards.
  - The Up next card (accent tint) shows "UP NEXT", the name (for example "Push Day", "Plyometrics · Week 3, Day 2", "Basketball", "Run"), a short subline, a large outlined icon and a full-width Start button. While a workout is unfinished, this card becomes the Resume / Finish and save / Discard card.
  - "Or train" shows three square tiles for the other types.
  - The week strip card shows "This week · N of G", a "5-day streak" line with FlameIcon only when the day streak is above 0 (otherwise the week streak, otherwise nothing), and Monday–Sunday dots: filled orange on days with a finished workout, today outlined in lavender.
  - The weigh-in reminder becomes a slim row inside the week strip card.
  - The encouragement line and the three-chip streak row are removed from Home. The streaks stay on the Awards screen.
- **Up next rule (`engine/upnext.ts`):** `upNext(sessions, now): TrainingType` returns the type with the most finished sessions in the last 28 days, ties broken by the most recent, defaulting to `strength`. `weekDays(sessions, now): boolean[7]` gives Monday–Sunday flags for the current week.

### 19. Calisthenics and mobility (Req 21)
- **Type:** `TrainingType` gains `'calisthenics'`. Every place that switches on the type (Home tiles, `TRAINING_ICON`, `upNext`, history titles, Progress, CSV, awards) gets a case. A new `CalisthenicsIcon` (outlined figure with raised arms) joins `components/Icons.tsx`.
- **Data (`data/calisthenics.ts`):**
  ```ts
  type DrillId = 'prep' | 'cd1' | 'cd2' | 'cd3' | 'recovery'
  interface CaliExercise { key: string; art: string; name: string; cadence: 'Slow' | 'Moderate'; focus: string[]; why: string; how: string[]; tips: string[] }
  interface CaliDrill { id: DrillId; name: string; blurb: string; purpose: string; reps: string; exercises: CaliExercise[] }
  CALI_DRILLS: CaliDrill[]  // order: prep, cd1, cd2, cd3, recovery
  ```
  - Content is written in our own words from FM 7-22 chapters 8 and 9 (purposes, counts, check points and the body-segment tables). It describes movement and form only.
  - Recovery Drill exercises reuse `FULL_BODY_STRETCH` (same keys, same pictures, same guided timing).
  - `art` is the picture key (`<art>-start.png` and `-end.png`), listed in `calisthenics-images.md`.
- **Session builder (`engine/calisthenics.ts`):**
  - `nextConditioning(sessions): 'cd1'|'cd2'|'cd3'` returns the drill after the one used in the latest finished Calisthenics workout (cd1 when none).
  - `defaultDrills(sessions): DrillId[]` is `['prep', next, 'recovery']`.
  - `buildCalisthenicsSession(drills: DrillId[], id, now)` orders the chosen drills canonically and creates one item per exercise: Preparation and Conditioning items are `bodyweight`-style reps items (default 5, range 1 to 10) with `key = <drill>:<art>`; Recovery items use the existing stretch check items. Title: "Calisthenics" plus the chosen drill names when fewer than all three groups are selected.
- **Screens:**
  - `screens/CalisthenicsSetup.tsx`: Back, title, five drill cards (name, "10 exercises", short blurb, "i" button, a checkmark toggle on the card), Start. Selection state follows `defaultDrills`. A drill card shows a gold-free accent border when selected.
  - `components/InfoSheet.tsx`: bottom sheet with a title, sections and a Close button; scrolls inside itself; used by the drill info and the exercise info.
  - In the Wizard, a small "i" button sits beside the exercise name. The step shows the cadence as a badge and a reps dial (existing bodyweight reps control, default 5, max 10). Missing pictures use the existing `ExerciseArt` failure fallback.
- **Rep default:** 5 repetitions, matching the manual's first phase. The dial goes to 10, matching its second phase. No suggestions or level-ups apply (bodyweight, no weight).
- **Progress:** a "Cali" segment lists finished Calisthenics workouts (date, drills, duration), reusing the existing workout log list.
- **Awards:** `type-calisthenics` ("First calisthenics") and `type-five` ("All five types") are added. `type-all` keeps its meaning (strength, plyometrics, basketball, run), so earned badges stay earned.
- **Export:** items write rows with the reps in the existing reps column, training "Calisthenics".

### 20. Yoga (Req 22)
- **Source of the flows:** the Full flow follows the block order described in Req 22.16 (supplied by the user as a written outline). Pose names are the traditional ones; all text is our own wording, and the app does not use any program's name or branding. The outline gives hold times only for the three balance poses (about 30 seconds per side), so every other hold time is a typical class hold chosen to reach the target lengths. All holds live in one file so they can be changed in one place; a code comment says so.
- **Type:** `TrainingType` gains `'yoga'`; `YogaIcon` joins `components/Icons.tsx` and `TRAINING_ICON`.
- **Data (`data/yoga.ts`):**
  ```ts
  interface YogaPose { key: string; art: string; name: string; mirror: boolean; focus: string[]; why: string; how: string[]; tips: string[] }
  interface YogaStep { pose: string; seconds: number; sides: 1 | 2 }   // seconds = hold per side
  YOGA_POSES: YogaPose[]       // the 46 poses in calisthenics-images.md (art key = file name without .png)
  FULL_FLOW: YogaStep[]        // 87 to 93 minutes
  SHORT_FLOW: YogaStep[]       // 28 to 32 minutes, every pose also in FULL_FLOW
  YOGA_MOVE_SEC = 4            // time to move into a pose
  YOGA_SWITCH_SEC = 4          // time to switch sides
  ```
  Full flow blocks (target 87 to 93 minutes): warm-up and sun salutations (about 8 minutes); twelve standing sequences with a vinyasa between each (about 44 minutes: each pose 30 to 45 seconds per side, vinyasa poses 5 to 10 seconds each); three balance poses at 30 seconds per side (about 4 minutes with transitions); floor work (about 20 minutes); core circuit of seven moves at 30 to 45 seconds each (about 5 minutes); closing with happy baby, child's pose, a 5-minute corpse pose and three Oms (about 9 minutes). The subagent chooses the exact poses per sequence from the Req 22.16 list and tunes the holds to hit the target. Short flow blocks (target 28 to 32 minutes): warm-up (4 minutes), four standing sequences with vinyasas (12), two balance poses (2), floor section (5), three-move core circuit (2), closing with a 3-minute corpse pose and three Oms (4).
- **Timeline (`engine/yoga.ts`, pure):**
  - `stepSeconds(step)` = move + hold + (sides = 2 ? switch + hold : 0).
  - `flowSeconds(flow)` = sum of `stepSeconds`.
  - `yogaAt(flow, t)` returns `{ index, phase: 'move'|'hold1'|'switch'|'hold2'|'done', left, side: 1|2, remaining }`, where `left` is the whole seconds left in the phase (ceiling) and `remaining` the whole seconds left in the flow. `t` is the elapsed flow time in seconds.
  - `buildYogaSession(kind: 'full'|'short', id, now)`: a `Session` with `type: 'yoga'`, `mode: 'yoga'`, `yoga: { kind, startedAt, pausedMs, pausedAt?, skippedMs }` and one check item per step (key `yoga:<index>:<pose>`).
  - `elapsedMs(yoga, now)` = `(pausedAt ?? now) - startedAt - pausedMs + skippedMs`, so it survives reloads and backgrounding. `skipPose` adds the rest of the current step to `skippedMs`. `pause`/`resume` set `pausedAt` and add to `pausedMs`.
  - On finish: `finishedAt`, `durationSec` (elapsed time), items before the current step are marked done.
- **Screens:**
  - `screens/YogaSetup.tsx`: two equal cards, "Full flow" and "Short flow" (pose count, length, `InfoButton` with what the flow contains), Start. No suggested option.
  - `screens/YogaPlayer.tsx`: the pose picture (single picture, mirrored with CSS `scaleX(-1)` on the second side when `pose.mirror`), name, side label, large countdown, next pose, remaining time, Pause/Resume, Skip pose, `InfoButton`. Tick each second from the clock. Coach: name and side at `move`, "Switch sides." at `switch`, countdown beeps for the last 3 seconds of a hold when beeps are on, a closing line at the end. Lock Screen uses the Live Activity bridge with the pose name and hold countdown. Keeps the screen awake like Open play. Missing picture uses the single-picture fallback.
  - Summary and Progress: Yoga session shows the flow, time and poses done. Progress gets a "Yoga" view; the view selector becomes a sideways-scrolling chip row for seven views (Req 23.7).
- **Pictures:** `SingleArt` accepts any key starting with `yoga-` (file `public/exercises/<key>.png`).
- **Awards:** `type-yoga` ("First yoga"), `yoga-full` ("Full flow", finish the Full flow once) and `type-six` ("All six types"). `type-all` and `type-five` keep their meaning.
- **Export:** one row per Yoga session (training "Yoga", workout = flow name, workout minutes = time spent, focus = poses completed).

### 21. Home with six equal types and the fixed Calisthenics workout (Req 23, 24)
- **Home (`screens/TrainHome.tsx`), wheel layout (approved mock "B · Wheel"):** header (logo, greeting, trophy), the slim week card, then the wheel (`components/TypeWheel.tsx`). The fixed order is Strength, Plyometrics, Calisthenics, Yoga, Basketball, Run. `upNext` and its tests (Property 19) are removed because Home no longer suggests a workout; `weekDays` stays.
- **Wheel math (`engine/wheel.ts`, pure):** `wheelStep(index, delta, n)` = `((index + delta) % n + n) % n`; `wheelOffset(i, center, n)` = the signed distance from the centre, in the range `-floor(n/2)` to `ceil(n/2) - 1` (for six types: -3 to 2); `wheelSlot(offset)` maps offsets -2 to 2 to a position on the arc (x, y, scale, opacity) and offset -3 to a hidden slot.
- **`TypeWheel` behaviour:**
  - **Photo cards (Req 23.9, 23.10):** each item is a rounded landscape card (16:9, radius 18 px) showing its photo from `public/categories/<file>.webp` with `object-fit: cover` and a per-type focal point (`object-position`) so the athlete stays in frame (the photos put the athlete right of centre: strength about 66% across, plyometrics 72%, calisthenics 75%, yoga 66%, basketball 68%, run 72%; verify in the browser and adjust). Photo files: strength → `strength-training.webp`, jump → `plyometrics.webp`, calisthenics → `calisthenics.webp`, yoga → `yoga.webp`, hoops → `basketball.webp`, run → `outdoor-run.webp`. The centre card is about 270×152 at 390 wide (about 220×124 at 375×667), the ±1 cards about 60% of that, the ±2 cards about 46%, with lower opacity farther out. Each card has a small round icon badge (outlined type icon on a dark translucent circle) in its top-left corner. The centre card shows the name (24 px, bold, white) and the status line (13 px) over a bottom gradient (`linear-gradient(transparent, rgba(0,0,0,.72))`). A failed photo (`onError`) renders the accent-tint card with the large outlined icon instead.
  - Items sit on a shallow arc: centre scale 1, offset ±1 scale about 0.62, offset ±2 scale about 0.48, with lower opacity farther out. A dashed arc line is drawn behind them.
  - Pointer events (touch and mouse) on the wheel area: dragging moves the items continuously; on release the wheel glides by the drag velocity and snaps to the nearest type (a CSS transition of about 250 ms; instant when `prefers-reduced-motion`). A drag of less than 6 px counts as a tap.
  - Tapping a side item turns the wheel to it. Tapping the centre icon or the Open button calls `onOpen(type)`. Previous and Next are visually hidden buttons with aria-labels "Previous type" and "Next type", plus left and right arrow keys when the wheel has focus. The centre card has `aria-live="polite"` text so a screen reader announces the selected type.
  - Dots below show the position (one per type, the selected one larger and lavender). The wheel's index is kept in a module-level variable so it survives leaving and returning to Home within a session, and starts at 0 on launch.
- **Active workout:** the active card (Resume, Finish and save, Discard) replaces the week card. Opening a type from the wheel shows the existing sheet. The weigh-in row only shows in the week card.
- **Status lines:** Strength "<day> next", Plyometrics "Week W, Day D" (or "15-week program complete"), Calisthenics "Conditioning N next", Yoga "Full or short flow", Basketball "Drills or open play", Run "GPS distance and pace".
- **Fit:** the wheel area is about 300 px tall at 390×844 and about 250 px at 375×667 (centre icon 80 px and 56 px, status text one line); under `max-height: 700px` the week card and spacing shrink so everything fits without scrolling.
- **Calisthenics (`screens/CalisthenicsSetup.tsx`):** becomes a "Today" screen: Back, title, subtitle "Today's workout", three fixed rows (Preparation Drill, Conditioning Drill N with "next in rotation", Recovery Drill), each with exercise count, one line on what it is for and an `InfoButton`, then Start, which calls `buildCalisthenicsSession(defaultDrills(sessions), ...)`. No selection state.

### 22. Warm cream light theme (Req 25)
- **Palette:** `theme.ts` `PALETTE` and the `:root` variables in `styles.css` change together. New values: `bg #fbf5ea`, `card #ffffff`, `line #eadfc9`, `text #241b3a`, `muted #6f6553`, `accent #7d27bd`, `accentText #6a1fa3`, `accentTint #f1e7fa`, `done #eb8121` (fills, dots), `doneText #a8530a`, `gold #d6b481` (fills, borders), `goldText #8a6414`, `goldTint #f5ead6`, `chip #241b3a`. `--gold` text uses are switched to `--gold-text`; `--done` text uses are switched to `--done-text`; text on `--accent` buttons stays white; text on an orange button is `--text`.
- **Contrast:** Property 13 (palette text contrast) is updated to the new pairs: text, muted, accentText, doneText and goldText against bg, card and their tints, plus white on accent and text on done. Every pair must be at least 4.5.
- **Logo chip:** the logo image sits in a `.logo-chip` (dark `--chip` background, rounded 10 px, 6 px by 10 px padding) on Home, sign-in, Setup_Wizard and Settings. The Intro animation lands on the `img` inside the chip. The launch screen storyboard and `.intro` background stay dark.
- **Native and web shell:** `Info.plist` status bar style becomes dark content (`UIStatusBarStyleDarkContent`), `capacitor.config.ts` `backgroundColor` becomes `#fbf5ea`, `index.html` `theme-color` and the web manifest `theme_color` and `background_color` become `#fbf5ea`. The widget and Live Activity palette in Swift is unchanged.
- **Charts, overlays and sheets:** chart lines and fills use variables; the dark translucent overlay behind sheets stays `rgba` black; the level-up banner and badge chips use `--gold-tint` with `--gold-text`; badge "locked" state uses `--muted` on `--card`; shadows are soft and use a purple-tinted `rgba`.
- **Pictures:** exercise art already sits on a light `.art` card; yoga and open play pictures use the same card. Transparent pictures stay on white cards.

### 23. Home dashboard under the wheel (Req 26)
- **Layout (approved mock "C · Wheel + your week"):** header (logo chip, trophy, greeting), a smaller wheel (centre photo card about 220×124, Open button 180×42, dots), then three blocks: "LAST WORKOUT" card, "YOUR WEEK" tiles and dots, and the "Next badge" strip. The old slim week card is removed. The weigh-in row and the active workout card slot in as in Req 26.7 and 26.8.
- **Engine (`engine/dashboard.ts`, pure):**
  - `lastWorkout(sessions, now)` returns the latest finished session as `{ session, type, title, daysAgo, minutes, sizeLabel }` or `null`. `sizeLabel` is "N exercises" for strength, plyometrics, basketball and calisthenics (count of items, not dropped), "N poses" for yoga (completed poses), "Open play" for open play, and the distance for a run.
  - `weekSummary(sessions, goal, now)` returns `{ workouts, goal, minutes }` for the current Monday-to-Sunday week (minutes = sum of `durationSec` of finished sessions divided by 60, rounded).
  - `nextBadge(sessions, heights, bodyWeights, unit, now, goal)` considers only the groups Workouts, Day streak, Week streak and Weekly goal. For each badge not yet earned it computes `remaining = threshold - current` where `current` is the finished-workout count, the current day streak, the current week streak or the current goal streak; it returns the one with the smallest `remaining` (ties go to the one defined first) as `{ badge, remaining, unit: 'day'|'week'|'workout' }`, or `null` when none remain. Thresholds come from the badge ids (`workouts-25`, `days-7`, `weeks-4`, `goal-4`).
  - Text helpers: `agoLabel(daysAgo)` ("Today", "Yesterday", "N days ago"), `toGoLabel(next)` ("2 days to go", "1 week to go", "3 to go").
- **Start again:** `onSetup(type)` as the wheel does. `App.tsx` passes an optional `initialDay` to `StrengthSetup` so it opens on the plan day whose name equals the last workout's title (falling back to the rotation when none matches).
- **Components:** `components/HomeDashboard.tsx` renders the three blocks from the engine results; `screens/TrainHome.tsx` composes header, `TypeWheel` and `HomeDashboard`.
- **Fit:** the three blocks use fixed compact heights (Last workout about 72 px, tiles about 76 px, dots 36 px, badge strip 34 px). Under `max-height: 700px` the badge strip is hidden, tiles shrink to about 58 px, and the wheel card shrinks as before.

### 24. Running and movement drills (Req 27)
- **Data:** `DrillId` gains `'hsd' | 'mmd1' | 'mmd2'`; `CALI_DRILLS` order becomes prep, hsd, mmd1, mmd2, cd1, cd2, cd3, recovery (the canonical order used by `orderDrills`). Content comes from FM 7-22 chapter 6 (Hip Stability Drill, from about line 8100 of the extracted text under "HIP STABILITY DRILL"), chapter 10 (Military Movement Drills 1 and 2), written in new wording.
- **Exercise keys and pictures:** `lateral-leg-raise`, `medial-leg-raise`, `bent-leg-lateral-raise`, `single-leg-tuck` (new), `single-leg-over` (existing picture), `verticals`, `laterals`, `shuttle-sprint`, `power-skip`, `crossovers`, `crouch-run` (new). Each new one has `<key>-start.png` and `<key>-end.png`.
- **Logging:** hsd exercises are reps items (like Preparation). mmd1/mmd2 exercises are `check` items with a `cue` ("25 yards out, 25 yards back", plus the manual's pace cue, such as "accelerate to near top speed on the last 25 yards" for the shuttle sprint and crouch run) and a Done button; no rep dial and no timer.
- **Builder:** `buildCalisthenicsSession(drills, ...)` already orders by canonical order; the title is "Running drills" when the drills are exactly hsd + mmd1 + mmd2. `defaultDrills` is unchanged (prep, next conditioning, recovery).
- **Screens:** `RunSetup` gets a "Running drills" card above Start (icon `RunIcon`, text "Warm up before your run", an `InfoButton` listing the three drills, and a Start button for the drills workout). `CalisthenicsSetup` gets an "Add running drills" switch row below the three fixed rows (off by default, not remembered); when on, the Start button builds `[prep, hsd, mmd1, mmd2, next-cd, recovery]`.

## Data Models

```ts
interface Settings {
  // existing ...
  voiceURI?: string;
  setupDone?: boolean;
  profile?: { firstName: string; lastName: string };
}
interface SessionItem {
  // existing ...
  warmup?: LoggedSet;            // not counted
  levelUp?: { from: number; to: number };
  skippedAt?: number;            // epoch ms of first skip
}
interface Session { rest?: { until: number; total: number; program?: boolean; setup?: boolean } }
interface BodyWeight { id: string; date: string; weight: number; unit: Unit }
```
New DynamoDB sort key: `BODYWT#<YYYY-MM-DD>#<id>`, already allowed by the server validation. Cognito adds optional `given_name` and `family_name`.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system: a formal statement about what the system should do. Properties are the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Stretch phases follow 10 / 30 / 5 / 30
*For any* elapsed time t ≥ 0, `stretchAt(t)` returns ready for t < 10, side 1 for 10 ≤ t < 40, switch for 40 ≤ t < 45, side 2 for 45 ≤ t < 75 and done for t ≥ 75, and `left` equals the ceiling of the seconds remaining in that phase.
**Validates: Requirements 1.1, 1.2, 1.3, 1.4**

### Property 2: Warm-up step only for unstarted weighted strength items
*For any* session and item, `needsWarmup` is true if and only if the session is strength, the item is weighted, it has no working sets, and it has no warm-up.
**Validates: Requirements 2.1**

### Property 3: Warm-up weight is about half, on the plate step
*For any* positive working weight w and unit, `warmupWeight(w)` is a positive multiple of the unit's step and within one step of w / 2.
**Validates: Requirements 2.2**

### Property 4: Warm-up sets never change suggestions, records or counts
*For any* finished history and any warm-up added to any of its items, `startFor`, `bestSet`, `bestWorkingWeight`, `exerciseEntries` and `setsLeft` return the same values as without it.
**Validates: Requirements 2.4**

### Property 5: Break kind
*For any* strength session and log transition, `breakAfterLog` returns `setup` (120 s) exactly when the exercise changes and the next item is a strength exercise, `rest` (restSec) when the same weighted exercise continues, and `none` for check items or the end of the workout.
**Validates: Requirements 3.1**

### Property 6: Skipped items return at the end, in skip order
*For any* session and any sequence of log and skip actions, the wizard's queue lists every not-skipped pending item in plan order before every skipped pending item, and skipped items appear in the order they were first skipped.
**Validates: Requirements 10.1, 10.2**

### Property 7: Nothing is lost until skipped twice
*For any* sequence of log and skip actions, every item is either complete, pending, or dropped, and an item is dropped only after being skipped twice.
**Validates: Requirements 10.4**

### Property 8: Level-up rule
*For any* previous best p (or none), set (w, r) and goal, `levelUpFor` returns a level-up if and only if p exists, r is inside the goal's rep range, and w > p.
**Validates: Requirements 11.1, 11.3**

### Property 9: At most one level-up per exercise per workout
*For any* sequence of working sets logged on one item in a workout, at most one level-up is recorded on that item.
**Validates: Requirements 11.5**

### Property 10: Weigh-in reminder
*For any* list of body-weight entries and date d, `needsWeighIn` is true if and only if no entry's date falls within the 7 days ending on d.
**Validates: Requirements 12.2**

### Property 11: Encouragement is always neutral
*For any* week stat (count ≥ 0, goal ≥ 1) and streak ≥ 0, `encouragement` and `finishGreeting` return a non-empty line that contains none of the banned claim words (e.g. "health", "lose", "burn", "guarantee", "results").
**Validates: Requirements 8.5, 8.7**

### Property 12: English voice filter
*For any* list of voices, `englishVoices` returns only voices whose language starts with "en", with no duplicates by `voiceURI`, and with Premium/Enhanced voices before standard ones.
**Validates: Requirements 4.1**

### Property 13: Palette text contrast
*For each* text color in the Palette used on `--bg` or `--card`, the WCAG contrast ratio is at least 4.5.
**Validates: Requirements 14.6**

### Property 14: Open play time excludes breaks
*For any* start time, sequence of non-overlapping breaks and time now ≥ start, `playMs + breakMs` equals the elapsed time, `playMs` never decreases while not on a break, and `playMs` does not change while on a break.
**Validates: Requirements 16.4, 16.5**

### Property 15: Day streak matches a brute-force count
*For any* set of finished-workout days and date now, `dayStreak.current` equals the number of consecutive days with a workout ending today (or ending yesterday when today has none), and `best` is the longest run of consecutive workout days and is ≥ `current`.
**Validates: Requirements 17.1, 17.2, 17.3**

### Property 16: Badges are never lost
*For any* history and any extra finished session added after it, every badge earned before is still earned with the same earned date, and `newBadges` lists exactly the ids that were added.
**Validates: Requirements 17.5**

### Property 17: Badge thresholds
*For any* history, a workout-count badge with threshold n is earned if and only if there are at least n finished workouts, and its earned date is the date of the n-th one.
**Validates: Requirements 17.4, 17.5**

### Property 18: Allowed voices and default
*For any* list of voices and saved voice, `allowedVoices` returns only voices whose base name is one of Tessa, Daniel, Karen, Moira, Rishi or Samantha, at most one per name, and `resolveVoice` returns the saved voice when it is allowed and available, else Tessa when available, else the first allowed voice, else undefined.
**Validates: Requirements 18.5, 18.6**

### Property 19: Up next suggestion
*For any* history and date, `upNext` returns the type with the most finished sessions in the 28 days ending on that date (the most recent on a tie), and `strength` when there are none.
**Validates: Requirements 18.10**

### Property 20: Calisthenics session builder
*For any* non-empty selection of drills in any order (with repeats removed), `buildCalisthenicsSession` returns items that are exactly the exercises of the selected drills, each once, ordered by Preparation, Conditioning 1, 2, 3, Recovery and then by each drill's own exercise order; Preparation and Conditioning items start at 5 repetitions; and `nextConditioning` always returns the drill after the latest finished one, cycling cd1, cd2, cd3.
**Validates: Requirements 21.3, 21.4, 21.5**

### Property 21: Yoga timeline
*For any* flow of steps (seconds ≥ 1, sides 1 or 2) and any elapsed time t ≥ 0, `yogaAt` returns an index that never decreases as t increases, returns `done` exactly when t ≥ `flowSeconds(flow)`, returns `left` equal to the ceiling of the seconds left in the current phase, and the sum of the phase lengths over all steps equals `flowSeconds(flow)`; and `elapsedMs` does not change while paused and never decreases over time.
**Validates: Requirements 22.7, 22.10**

### Property 22: Wheel position
*For any* index i in 0..n-1 (n ≥ 2) and any whole number of steps k, `wheelStep` returns an index in 0..n-1, `wheelStep(wheelStep(i, k, n), -k, n)` equals i, `n` steps in either direction return to i, and for every centre c the offsets `wheelOffset(j, c, n)` over j = 0..n-1 are all different, include exactly one 0, and each lies between `-floor(n/2)` and `ceil(n/2) - 1`.
**Validates: Requirements 23.1, 23.3**

### Property 23: Next badge
*For any* history, if `nextBadge` returns a badge, that badge is not earned, its `remaining` is at least 1 and equals its threshold minus the matching current value (workout count, day streak, week streak or goal streak), and no other unearned badge in those four groups has a smaller `remaining`; and it returns `null` exactly when every badge in those groups is earned.
**Validates: Requirements 26.5**

## Error Handling

- **Voices:** if listing fails or is empty, the picker shows "Default voice" only. If the saved voice is missing at speak time, speak with the default and keep the setting.
- **Audio ducking:** if `duck()` fails, speak anyway without ducking. If speech fails, still call `unduck()` (in `finally`).
- **Spotify:** every non-2xx status maps to a message. No device → "Open Spotify". Token refresh failure → disconnect with "Reconnect Spotify in Settings".
- **Cognito name update offline:** the name saves to Settings and is retried on the next sync.
- **Body weight:** values must be greater than 0 and below 1000 (lb) or 450 (kg). Future dates are blocked.
- **Setup wizard:** if it's closed mid-way, the choices made so far are kept and `setupDone` stays false, so it reopens at the first unfinished step.

## Testing Strategy

- **Unit tests (Vitest):** examples for the phrases, the warm-up UI state, CSV warm-up and body-weight rows, Spotify `play()` with mocked fetch (404 → devices → transfer; no devices → `needsApp`; 403/401 messages), and setup-wizard step navigation.
- **Property-based tests (fast-check, at least 100 runs each):** one test per correctness property above. Each is tagged `// Feature: app-update-feedback, Property N: <title>`. Generators cover random sessions (strength, jump, hoops), random log and skip sequences, weights and units, dates, week stats and voice lists.
- **Browser tests (Playwright, mocked Cognito and API):** run at 390×844 and 375×667 with no scrolling. Covers the guided stretch with a fast clock, warm-up → working set → setup pause → next exercise, the level-up overlay, the unfinished-workout sheet, the setup wizard, and the body-weight log and reminder.
- **On the iPhone (manual):** Spotify volume stays full except during call-outs, Play starts Spotify when it's idle, there's no shake-to-undo prompt, the voice picker and sample work, and the Lock Screen setup countdown shows.
