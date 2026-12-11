# Android QA plan (E4)

Nothing has been run on Android yet. This plan lets a tester run the same QA agents and Maestro flows on an Android
emulator, then on one real phone. The iOS runs are the reference: every area has scripted flows in
`apps/mobile/.maestro/<area>/` and a QA agent in `.claude/agents/qa-<area>.md`.

## What you need

- **The bug board link.** It's private: ask for it, and never write it into the repo.
- **Android Studio** with an emulator: Pixel 8, Android 15 (API 35), Google Play image. Java 17 or later for Maestro.
- **Maestro** (`curl -fsSL "https://get.maestro.mobile.dev" | bash`) and Claude Code.
- **The local stack** running from the repo root: `pnpm db:up`, the API (`pnpm --filter @gym-saas/api dev`, port
  9001) and Metro (`pnpm --filter @gym-saas/mobile start`, port 9005). See `docs/03-engineering/e2e-testing.md`.

## One-time setup

1. Start the emulator, then check it's listed: `adb devices` (for example `emulator-5554`). That id is the device
   id for every Maestro command: `maestro --udid emulator-5554 ...`.
2. Let the emulator reach the local API and Metro as `localhost`:
   `adb reverse tcp:9001 tcp:9001 && adb reverse tcp:9005 tcp:9005` (repeat after an emulator restart).
3. Build and install the debug app: `cd apps/mobile && npx expo run:android --port 9005`. This generates
   `apps/mobile/android/` locally; don't commit it (only iOS has committed native files).
4. Sign in once by hand as the fixture member (gym code `DEVGYM`, email `member@devgym.com`) to see the app runs.
   Passwords only ever go through `db/qa/with-fixture-env.sh`, never typed into prompts, flows or docs.

## Differences from iOS the flows will hit

The flows were written on iOS. Expect the first run of each area to need small flow fixes; fix the flow, not the app,
and list each fix in the run log.

| iOS | Android |
|---|---|
| `launchApp` passes `RCT_jsLocation: localhost:9005` | Ignored. With `adb reverse` the debug app finds Metro on its own; if it opens the dev launcher instead, tap the server entry and note it |
| `clearKeychain: true` signs the app out | Ignored. `clearState: true` already clears stored tokens |
| "Save Password? Not Now" sheet after sign-in | Google's "Save password?" prompt: dismiss with "Not now" or "Never" |
| No back button; flows tap "Back" | Also test the system back gesture and button (`back` command) on every pushed screen |
| `xcrun simctl ...` in the agent files | Use `adb` equivalents, e.g. `adb shell settings put system font_scale 1.3` for large text |

## How to run each area

Run the areas one at a time, in this order: workouts, overload-badges, nutrition-calendar, auth-onboarding,
checkin-home, chat-community, staff-mobile, ai-coach. In Claude Code, from the repo root, start each with a prompt like:

> Use the qa-workouts agent. Platform: Android emulator, device id emulator-5554 (Pixel 8, Android 15); pass
> `--udid emulator-5554` to every Maestro command and use adb instead of xcrun. Bug board: <link>. This is the
> area's first Android run: run the scripted flows, fix only Android selector or timing differences, then do the
> exploration list. Set the bug field "platform" to "Android emulator, Pixel 8, API 35". Write
> `docs/qa/runs/<date>-android-<area>.md`.

The agent files already cover test data, cleanup, the AI request budget (qa-ai-coach: at most 8 per run) and how to
file bugs. Bugs that only happen on Android get "(Android)" at the start of the title.

## Android-specific things to look at, in every area

- **Back:** the system back gesture and button on every pushed screen, sheet and dialog; back from Home doesn't land
  on the sign-in screen.
- **Keyboard:** fields stay visible above the keyboard (`adjustResize`), sheets with text fields, the number pad.
- **Status and navigation bars:** content not under the status bar or the gesture bar; light and dark mode.
- **Permissions:** notifications (Android 13+ asks), camera and photos (meal photo, PR photo).
- **Text size:** Settings → Display → Font size at the largest; nothing clipped.
- **Look:** shadows (elevation), fonts loaded, icons, the tab bar, ripple feedback on buttons.
- **Dates and times:** pickers, and times shown in the gym's time zone (the dev gym is Asia/Manila).

## Real phone (after the emulator pass)

Build an installable APK with EAS (`test-apk` profile, see `apps/mobile/README.md`) pointing at the test
environment, install it on one mid-range Android phone, and go through `docs/qa/real-device-checklist.md` on it.

## Recording

- Run logs: `docs/qa/runs/<date>-android-<area>.md`, one per area, same format as the iOS logs.
- Catalogues: add an "Android" column note or a "(Android)" result to the rows you ran in `docs/qa/<area>.md`.
- Never write the bug board link or a password into the repo.
