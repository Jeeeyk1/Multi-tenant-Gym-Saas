# Mobile end-to-end testing

The member app is tested end to end with [Maestro](https://maestro.mobile.dev). It drives the app on the iOS
Simulator the way a member would: tapping, typing and checking what's on screen. QA agents run the flows and record
the bugs they find.

## Layout

```
apps/mobile/.maestro/
  subflows/            # shared steps (sign-in, open Train, delete QA routines)
  workouts/            # one folder per area
    config.yaml        # flow order for the area; stops at the first failure
```

- Flows match on visible text and accessibility labels, not testIDs. A good accessibility label is also a stable test
  selector. If a flow can't find something, fix the label in the app first.
  - A control nested inside an element that is grouped for screen readers (for example, the Start button on a
    routine card) isn't visible to Maestro. Reach it another way, as the flows do, or add a `testID` if there's no
    other way. Don't break the grouping.
- Flows within an area may depend on earlier ones. For example, `workouts/02` starts the routine that `01` saves.
  List the order in the area's `config.yaml` (`executionOrder.flowsOrder`, with `continueOnFailure: false`). Flow
  `name`s match their file names.
- Flows clean up the data they create (the QA routine), so the shared fixture member never hits limits. Sessions
  stay in history.
- Credentials are passed with `-e` at run time and never written into flows. The repository is public.

## Running

Prerequisites:
- Maestro installed (`curl -fsSL "https://get.maestro.mobile.dev" | bash`; needs Java 17+).
- A booted simulator with a debug build of the app (`pnpm --filter @gym-saas/mobile exec expo run:ios --port 9005`).
- The local API and database running with the dev fixtures seeded.

```bash
cd apps/mobile
../../db/qa/with-fixture-env.sh 'maestro test .maestro/workouts \
  -e EMAIL="$QA_EMAIL" -e PASSWORD="$QA_PASSWORD" -e GYM_CODE=DEVGYM \
  --test-output-dir ../../.qa-output/workouts'
```

`db/qa/with-fixture-env.sh` reads the fixture member's sign-in from the seed file and runs the quoted command with
`QA_EMAIL` and `QA_PASSWORD` set, so the password never has to be typed or shown.

Screenshots and logs go to `.qa-output/`, which is gitignored.

## Test records

Every test session is documented in [`docs/qa/`](../qa/README.md):
- each area has a catalogue of checks with their latest result;
- each session has a run log of what was tested and whether it passed.

QA agents write both as part of their run.

## QA agents

Each area has an agent in `.claude/agents/qa-<area>.md`. It runs that area's flows, explores edge cases, and records
bugs on the team's private bug board (a claude.ai artifact). The board's link is given to the agent in its prompt
and is not stored in the repository.

| Agent | Area | Status |
|-------|------|--------|
| `qa-workouts` | My workouts, builder, active workout, rest timer, history | flows written |
| `qa-overload-badges` | Overload celebration, badges, deload weeks | flows written |
| `qa-nutrition-calendar` | Meal logging, progress calendar | flows written |
| `qa-auth-onboarding` | Gym code, sign-in, activation, sessions, onboarding, account deletion | flows written |
| `qa-chat-community` | Chat, channels, reporting and blocking, announcements | flows written |
| `qa-checkin-home` | Check-in, presence, Home, membership states | flows written |
| `qa-ai-coach` | AI coach chat, suggestions, meal ideas, usage limits (8 AI requests per run) | flows written |
| `qa-staff-mobile` | Staff screens in the mobile app, per role (owner, staff, trainer) | flows written |

`ux-review` is not a QA agent: it walks the app on its own simulator and writes a design review to `docs/ux/reviews/`.
Give QA and UX runs different simulators and pass `--udid` to every Maestro command.

`db/qa/with-fixture-env.sh` sets every fixture account's sign-in: `QA_EMAIL` / `QA_PASSWORD` (member),
`QA_STAFF_*`, `QA_TRAINER_*` and `QA_OWNER_*`.

New area agents copy `qa-checkin-home.md` (the newest template) and change the area, the spec, the exploration list
and the severity rules.

## Simulator gotchas

- A debug build keeps Metro's address in app storage, and `clearState` wipes it. Every `launchApp` passes
  `RCT_jsLocation: localhost:9005`.
- Maestro matches text without regard to case, and it also matches what's typed in text fields. Match result rows by
  their full label (for example `"Barbell Squat, .*"`), not by a bare name that's also in the search box.
- `hideKeyboard` is unreliable on iOS. Tap plain text instead. `back` is Android-only.
- On a fresh install, iOS asks to save the password and for Health access, and a run can earn a badge. The
  subflows in `subflows/dismiss-*.yaml` handle these.
- After a native dependency changes (for example expo-video), rebuild the app with
  `npx expo run:ios --no-bundler --device <udid>`. An old build fails with "Cannot find native module".
- To read JS console output without DevTools, connect to Metro's inspector (`/json/list` on port 9005) and listen
  for `Runtime.consoleAPICalled`.

## What the simulator can't test

Haptics, lock-screen notifications (the rest timer alert), HealthKit, the camera, real-device performance, and media
on r2.dev (blocked on some office networks). Check these by hand on a phone before a release.
