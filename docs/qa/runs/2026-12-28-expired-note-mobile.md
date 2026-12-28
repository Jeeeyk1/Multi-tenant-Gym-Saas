# Mobile QA of the expired read-only note, 2026-12-28

## Run 1

- **Build:** `feat/expired-read-only-note` @ 17748b8c ("expired members see the read-only note on every write screen").
- **Device:** iOS Simulator, iPhone 17 Pro, iOS 26.4 (QA simulator, UDID 85FFD9D4…), dark appearance. The debug app
  loads JS from this worktree's Metro (port 9055).
- **API:** this branch's API on port 9051, `TZ=UTC`, database `gym_saas_expired`. Gym DEVGYM is in Asia/Manila.
- **Who:** QA agent, following the qa-checkin-home, qa-workouts, qa-chat-community and qa-nutrition-calendar rules,
  2026-12-28 from 23:45 UTC (00:45 Manila).
- **Flows:** run from a git-ignored copy of `apps/mobile/.maestro` (`.qa-output/note-flows/`) with Metro 9005 → 9055
  and the helper scripts' API 9001 → 9051. Ad-hoc flows for the exploration lived in the same copy and aren't
  committed. Every Maestro command passed `--udid` and ran under a perl alarm. Credentials came from
  `db/qa/with-fixture-env.sh` and reached Maestro only as `-e` values; console output was filtered.
- **Membership state:** set in `gym_members` of `gym_saas_expired` only. "Expired" is stored `EXPIRED` with expiry
  2026-12-20. Put back to ACTIVE, expiry 2027-12-23, at the end.

### Setup

| Check | Result |
|-------|--------|
| The app loads this worktree's bundle from Metro 9055 (sign-in subflow with `RCT_jsLocation: localhost:9055`) | pass |
| The app talks to the 9051 API: an in-app sign-in adds a `refresh_tokens` row in `gym_saas_expired` (16:10:02Z) | pass |
| The native build runs this JS | pass |

- The first sign-in attempt was refused with "Too many attempts. Wait a few minutes" (the per-account sign-in limit,
  left over from earlier sessions). It passed a few minutes later. Not a bug.

### 1. The `expired/` flows (member stored EXPIRED)

| Flow | Result |
|------|--------|
| 01-workouts (Train, routine builder, empty workout, Submit PR) | pass |
| 02-chat (Browse channels, General thread) | pass |
| 03-nutrition-and-weight (Log a meal, Quick add, Nutrition, weigh-in) | pass after a selector fix |
| 04-badges | pass after a flow fix |
| Whole suite (config.yaml), after the fixes | pass (4 of 4) |

Fixes to the committed flows (selectors and timing only, no app code):

- **03:** `tapOn: "Close"` matched the sheet's backdrop, which is listed first and covers the whole screen. The tap
  landed on the sheet's centre and the sheet stayed open. It now taps the X (`text: "Close"`, `index: 1`).
- **04:** the first tap on the Me tab right after sign-in was swallowed (Home stayed on screen). The tap and the
  scroll to "See all badges" are now in a `retry`, as 01 already does for Train.
- On the first suite run, 02 to 04 failed before the fixes. 02 passed alone and in every later suite run; its first
  failure is counted as a flake.

### 2. Exploration as an expired member

Each screen was opened as the expired member. "Note" means `membership-read-only-note-<screen>` is shown once, as
the first thing in the screen's content, with "Your membership has expired. <What> paused until you renew it at your
gym. You can still see everything you logged." "Refused" means the API's `MEMBERSHIP_NOT_ACTIVE` with "Your
membership has expired. Renew it at your gym to continue." and a Ref, and nothing written (checked in the database).

| Screen | Note and text | The write | Reading |
|--------|---------------|-----------|---------|
| Train | pass: once, at the top ("Logging workouts is") | n/a | pass: weekly stats and My workouts shown |
| Routine builder (QA Push day) | pass: once, above the name ("Saving changes to your workouts is") | pass: Save workout refused (toast); name unchanged | pass |
| Active workout (started while ACTIVE, then expired) | pass: once, above the exercises ("Saving this workout is"), after the member data refreshed (below) | pass: Finish refused: "Not saved yet" with the message, Keep editing / Discard; no session row | pass: sets kept |
| Timer only picker | pass: once, above "What are you training today?" ("Logging workouts is") | **fail (BUG-0266)**: End workout is refused by the API, but the summary says "Workout complete!" and "Couldn't save your session. Check your connection and try again."; no session row. 2 of 2 (Strength, Cardio) | n/a |
| Nutrition | pass: once, above Today ("Logging meals is") | n/a | pass: the meal and the day's totals shown |
| Log a meal (menu) | pass: once, under the title ("Logging meals is") | n/a | n/a |
| Quick add | pass: same note stays at the top | pass: Log it refused inline; no meal row | n/a |
| Edit meal | pass: once, under the title ("Changing meals is") | pass: Save changes refused inline; meal unchanged | pass |
| Weigh-in sheet | pass: once, under the title ("Logging your weight is") | pass: Save refused inline; no weight row | pass: weight card shows the last weigh-in |
| Submit PR | pass: once, above Exercise ("Submitting PRs is") | pass: the app needs a photo first; the API refuses `POST /leaderboard/submissions` (403 `MEMBERSHIP_NOT_ACTIVE`) | pass: leaderboard loads (200) |
| Browse channels | pass: once, at the top ("Joining channels is") | pass: the member is in every channel, so there's nothing to join in the app; the API refuses a join (403 `MEMBERSHIP_NOT_ACTIVE`) | pass: list loads (200) |
| Chat thread (General) | pass: once, just above the message box ("Posting in chat is"); the box can still be focused | pass: send refused (socket ack `MEMBERSHIP_NOT_ACTIVE`; no message row); the text goes back into the box. The toast wasn't caught by Maestro, as recorded in BUG-0223 (wont_fix: the toast shows for 3.4 s and Maestro misses it). 3 of 3 | pass: history and live state |
| Badges | pass: once, above the equipped slots ("Equipping badges is") | pass: Equip in Consistency refused inline; API 403 | pass: 28 badges shown (200) |

Notes:

- **When the note appears after a mid-session expiry:** the note reads `members/me`, which is cached for 60 s and not
  refetched on focus. After the membership was expired with a workout open, the active workout and the routine
  builder showed no note until the cached member data went stale and a screen remounted (about a minute). The API
  still refused the save. Expected from the cache settings; not filed.
- **The "Not saved yet" summary** after a refused Finish shows the API's message, not the note. That's the refusal,
  as intended.
- **The timer workout's running stage** ("In progress") has no note; the picker before it does. That matches the
  change's list of screens.

### 3. Largest text size (AX5)

`content_size accessibility-extra-extra-extra-large`, from a fresh sign-in, member stored EXPIRED.

| Screen | Result |
|--------|--------|
| Train | pass: the note wraps in full (8 lines) and scrolls with the content; no overlap |
| Routine builder | pass: note, name and exercises scroll above the pinned Save workout |
| Active workout (empty) | pass: note above the timer row; Finish workout pinned below |
| Timer only picker | pass |
| Submit PR | pass |
| Log a meal | pass: note under the title, Snap it / Describe it below |
| Quick add | pass: the note scrolls under the header with the form; fields and Log it reachable |
| Nutrition | pass |
| Edit meal | pass |
| Weigh-in sheet | **fail (BUG-0267)**: with the note the sheet is taller than the screen, so its top sits at y=20: "Weigh-in" is drawn over the clock and the note scrolls behind the status bar. Save and Cancel are below the fold (reachable). For an active member at AX5 the sheet sits at y=309 and fits. 2 of 2 |
| Browse channels | pass |
| Chat thread | pass: the note sits above the message box. With the keyboard up at AX5 the note fills most of the space left for messages; it's the list header, so scrolling shows the history. Not filed |
| Badges | pass |

- The note's info icon stays small at AX5 next to the large text. That's the shared `Notice` style, not this change.
- The simulator was set back to the default size (`large`) afterwards.

### 4. Screen reader (Maestro hierarchy)

| Check | Result |
|-------|--------|
| On each of the 12 screens, `maestro hierarchy` shows the note as one element, with its testID and the whole message as its label | pass |
| No separate text element for the message inside it | pass |

### 5. Negative: ACTIVE member (expiry 2027-12-23)

| Check | Result |
|-------|--------|
| No note on Train, the routine builder, the active workout, the timer picker, Submit PR, Log a meal, Quick add, Nutrition, Edit meal, the weigh-in sheet, Browse channels, the chat thread or Badges (`assertNotVisible` on each testID, plus the text on Train and the active workout) | pass |
| Weigh-in sheet at AX5 without the note fits under the status bar | pass |
| checkin-home 01 to 04 | pass (4 of 4). 04 failed once in the suite (5 s, in its setup) and once on a Maestro-internal exception, then passed 2 of 2 alone. Counted as flakes |
| workouts 01 to 05 | pass (5 of 5). 05 failed once in the suite (32 s, near sign-in) and passed 2 of 2 alone. Counted as a flake |
| nutrition-calendar 01 | pass |
| chat-community 01 to 06 | pass (6 of 6) |

### Test data and clean-up

- Made while ACTIVE: the routine "QA Push day" (workouts/01) and the meal "QA expired note meal" (Quick add).
- The routine was removed by workouts/03; the meal was deleted in the app as an active member; the in-progress
  workouts were discarded.
- Nothing was written while expired (checked: routines, sessions, meals, weigh-ins, messages).
- **Member:** ACTIVE, expiry 2027-12-23, presence hidden.

## Bugs

- **BUG-0266** (medium, new, workouts): Timer only workout, expired member: End workout says "Workout complete!" and
  "Couldn't save your session. Check your connection and try again." instead of the membership message. Existing copy,
  not introduced by this change.
- **BUG-0267** (low, new, checkin-home): Weigh-in sheet at AX5, expired member: the note makes the sheet taller than
  the screen, so its title and the note run under the status bar. Caused by this change.
- **BUG-0223** (wont_fix): seen again as described; not reopened.

## Result

The note shows once, at the top, with the right text on all 12 screens, is one screen-reader element, and is gone for
an active member. The API still refuses every write and reading still works. One AX5 layout bug in the weigh-in sheet
(BUG-0267) comes from the change; BUG-0266 is older.
