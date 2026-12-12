# Android plan

Bring the FitOps member app to Android at the same quality as iOS, using the same loop the iOS work uses: run the QA
flows, record bugs, fix them, review security, open a PR. Machine setup is in
[`docs/03-engineering/android-setup.md`](../03-engineering/android-setup.md).

**Status (2026-12-11):** nothing has been run on Android yet. The app is Expo SDK 54 / React Native 0.81, so most
code is shared. Android's native project isn't committed (Expo generates it), and there are no Android push
credentials yet.

## Who does what

| Role | Who | Responsibilities |
|---|---|---|
| Android owner | Partner, with her own Claude Code session | Phases 1–6 below: setup, QA runs, fixes, PRs |
| Integrator | Project owner's integrator session | Reviews and merges PRs in order, checks shared changes on iOS, keeps the bug board in order |
| Project owner | Jake | Accounts and access, app identity (package name), Google Play and Firebase accounts, product decisions |

**Stream name:** `android`. The progress log is `docs/progress/YYYY-MM-DD-android.md`, so it never conflicts with the
other streams' logs.

## Phases

| Phase | Goal | Done when | Size |
|---|---|---|---|
| **0. Access** | Accounts ready | GitHub write access, Claude Code, bug board shared with her claude.ai account, Groq key with a spend limit, Cloudinary test credentials | ½ day (owner) |
| **1. Machine setup** | Local stack plus the emulator | `setup-local.sh --seed` runs, the API answers on 9001, `npx expo run:android` installs the app, sign-in as a fixture member works | 1 day |
| **2. First pass** | The app runs on Android without crashing | Every main screen opens (Home, Train, Nutrition, Chat, Profile, staff screens with a staff login). Crashes and blocking layout problems fixed. Android notes added to the setup doc | 1–2 days |
| **3. Flows on both platforms** | Every Maestro area passes on Android and still passes on iOS | Subflows handle Android system dialogs. Flows don't use iOS-only launch arguments on Android. QA agents accept an Android device. No flow is left Android-broken | 3–4 days |
| **4. QA runs** | Each area tested on Android by its QA agent | All eight areas run on Android. Bugs on the board marked **Android**. Run logs in `docs/qa/runs/` | 2–3 days |
| **5. Fix loop** | Android bugs fixed | Critical and high Android bugs fixed and merged; medium ones triaged with the owner | ongoing |
| **6. Android-only work** | Features that need Android setup | Push notifications through Firebase (FCM): `google-services.json`, FCM credentials uploaded to EAS, tested on a phone. Back-button behaviour checked on every screen. Health Connect decided (probably after launch) | 2 days, after the owner creates the Firebase project |
| **7. Release builds** | Testers and Play internal testing | EAS `test-apk` build installed on real phones. Play Console internal testing track live. Real-phone checklist done (camera QR, push, keyboard, performance on a mid-range phone) | 1–2 days, after the package name and Play account are decided |

Phases 1–5 don't depend on any decision from the owner. Phases 6–7 need the final package name (today
`com.gymSaas.mobile`), the Firebase project and the Google Play account.

### Phase 3 in detail: making the QA setup work on Android

The flows and agents were written for the iOS Simulator. Change them so one set works on both platforms:
- **Launching:** every `launchApp` passes the iOS-only `RCT_jsLocation` argument. On Android, Metro is reached through
  `adb reverse tcp:9005 tcp:9005`, so that argument isn't needed there. Use Maestro's platform conditions
  (`runFlow` with `when: platform: Android` / `iOS`) in a shared `launch-fresh` subflow, so flows don't repeat it.
- **System dialogs:** add Android cases to `subflows/dismiss-*.yaml` (Google "Save password?", notifications
  permission on Android 13+, camera permission). Keep the iOS cases.
- **QA agents** (`.claude/agents/qa-*.md`): today they assume `xcrun simctl` and `--udid`. Add a "Platform" input:
  for Android, check the device with `adb devices`, run `maestro --device <id>`, and set the bug's `platform` field
  to the Android version and device (for example "Android 15, Pixel 8 emulator").
- **Selectors:** flows match accessibility labels. If an Android screen reader label differs from iOS, fix the label
  in the app (one label for both), not the flow.
- **Keep iOS green.** Any change to a shared flow or subflow must still pass on iOS. The integrator runs the iOS
  flows before merging (below).

### Phase 4 in detail: what to look at on Android in every area

Besides each area's flows and exploration list, check these on every screen of the area:
- **Back:** the system back gesture and button on every pushed screen, sheet and dialog; back from Home doesn't land
  on the sign-in screen.
- **Keyboard:** fields stay visible above the keyboard, including sheets with text fields and the number pad.
- **Status and navigation bars:** content isn't under the status bar or the gesture bar, in light and dark mode.
- **Permissions:** notifications (Android 13+ asks), camera and photos (meal photo, PR photo).
- **Text size:** Settings → Display → Font size at the largest (`adb shell settings put system font_scale 1.3` and up);
  nothing clipped.
- **Look:** shadows (elevation), fonts loaded, icons, the tab bar, ripple feedback on buttons.
- **Dates and times:** pickers, and times in the gym's time zone (the dev gym is Asia/Manila).

Bugs that only happen on Android get "(Android)" at the start of the title. On a real phone, also go through
[`docs/qa/real-device-checklist.md`](../qa/real-device-checklist.md).

## The workflow for every task

The same rules as the rest of the project (`CLAUDE.md`):

1. **Branch** from a fresh `develop`: `fix/android-<short-name>`, `test/android-<area>` or `feat/android-<name>`.
   One topic per branch.
2. **Find it:** a QA agent run, or a bug from the board. Record each bug on the board with steps, expected and actual
   results, severity, and platform **Android**.
3. **Fix it:**
   - Prefer shared fixes that are correct on both platforms.
   - Use `Platform.OS === 'android'` only for real platform differences.
   - Never put a business rule in the app; rules belong to the API.
4. **Test:**
   - Re-run the area's flows on Android.
   - Add or update unit tests where the fix touched logic.
   - Run the checks: mobile typecheck (`cd apps/mobile && npx tsc --noEmit`), mobile lint (no new warnings), and the
     API tests if the API changed.
5. **Security review** before the PR (CLAUDE.md, "Security review before every PR"): run `/security-review` on the
   branch and fix what it finds. Mobile-specific checks:
   - tokens stay in SecureStore
   - no secrets in `EXPO_PUBLIC_*` variables
   - no HTTP URLs in release builds
   - deep links can't open screens the user isn't allowed to see
   - logs contain no personal data
6. **PR into `develop`:**
   - Fill in the template's Summary, Testing and Security review sections.
   - Say which platforms you tested.
   - If the change touches shared code, write **"Needs an iOS check"** in the PR.
   - Never merge your own PR.
7. **CI must be green.** Then the integrator reviews, runs the iOS flows for shared changes, and merges.
8. **Record it:**
   - Update the run log in `docs/qa/runs/` and the area catalogue in `docs/qa/`.
   - Mark the bug fixed on the board with the PR number.
   - Append to today's `docs/progress/YYYY-MM-DD-android.md`.

**Don't:**
- push to `develop` or `main` directly
- commit `android/` (it's generated)
- commit secrets, `.env` files, the bug board link or `google-services.json` (it goes in EAS as a file secret)
- edit the iOS native project (`apps/mobile/ios/`)

## Working alongside iOS

Most bugs will be in shared code, so an Android fix can change iOS too. Three rules keep both platforms working:
- Shared screen changes carry the **"Needs an iOS check"** note. The integrator runs the iOS flows for that area
  before merging.
- Big shared changes (navigation, the design system in `components/ui`, the tab bar) are agreed with the owner first,
  because the Design stream owns them.
- If an Android fix needs a design change, record it on the board as a design issue instead of restyling the screen.

## Kick-off prompt

Paste this into a Claude Code session started in the repository folder once Phase 0 is done. Replace the two
placeholders; never commit them.

```text
You're the Android stream for FitOps, a multi-tenant gym SaaS (NestJS API, Next.js web, Expo React Native app).
Your job is to bring the member and staff mobile app to Android at the same quality as iOS.

Read first, in order: CLAUDE.md, docs/implementation/android-plan.md, docs/03-engineering/android-setup.md,
docs/03-engineering/e2e-testing.md, docs/qa/README.md, and the latest docs/progress/ files.

Work through the plan's phases in order, starting with Phase 1 (machine setup). Follow the plan's "workflow for
every task" for every change: a branch per topic from a fresh develop; QA flows and agents to find bugs; bugs on the
bug board marked Android; fixes that keep iOS working; the checks; a security review before every PR; a PR into
develop that says which platforms were tested, and "Needs an iOS check" when shared code changed. Never merge your
own PR and never push to develop or main.

My machine: <macOS / Linux / Windows 11>. Android device for QA: the emulator from the setup doc
(find its id with `adb devices`).
Bug board (private, never write it into the repo): <bug board link>

Before each phase, tell me the plan in a few lines and ask about anything unclear. At the end of each working
session, append to docs/progress/<today>-android.md (what you did, decisions, what's next). Never print passwords,
tokens or keys; run anything that needs fixture logins through db/qa/with-fixture-env.sh. If a step needs an account
or a decision only the project owner can give (Firebase, Google Play, package name), stop and say what's needed.
```

## Unattended runs (overnight or 24 hours)

Claude Code can keep working while nobody is at the computer: run QA flows, file bugs, fix them, review security
and open PRs. It can't merge, check iOS, or make account or product decisions, so a person reviews what it produced
each morning.

### Before leaving it running

1. **Keep the Mac awake.** Plug it in. In System Settings → Battery (or Energy), stop it sleeping when the display is
   off. Start `caffeinate -dimsu &` in a terminal. Close the lid only if an external display is attached.
2. **Start the stack once by hand**, to know it works: Docker running, `pnpm --filter @gym-saas/api dev`, the
   emulator, both `adb reverse` lines, and Metro on 9005. The prompt below restarts any of these that fall over.
3. **Avoid permission prompts.** A prompt waiting for a click stops the whole run. Use Claude Code's **auto mode**
   (Shift+Tab cycles the modes), which allows routine commands and still blocks risky ones. You can also allow the
   project's routine commands in advance with `/permissions` (pnpm, npx, adb, maestro, git, gh, docker). Don't use
   a mode that skips all checks.
4. **AI spend:** the Groq key has a monthly spend limit, and the AI area may make at most 8 AI requests per run.
5. **Run it as a loop:** start Claude Code in the repo folder and send `/loop` followed by the prompt below. `/loop`
   re-runs the prompt by itself: Claude picks the next task, finishes it, records it, and continues. Stop it any
   time with Esc, or tell it to stop the loop.

### The unattended prompt

```text
You're the Android stream for FitOps, working unattended (nobody will answer questions for hours). Follow
CLAUDE.md, docs/implementation/android-plan.md and docs/03-engineering/android-setup.md.

Each time you run:
1. Health check. Docker containers up, the API answering at http://localhost:9001/api/v1/health, the emulator in
   `adb devices`, `adb reverse` for 9001 and 9005, Metro on 9005. Restart whatever is down. If the same part fails
   three times in a row, write it under "Blocked" in today's docs/progress/<today>-android.md and stop the loop.
2. Pick the next task, in this order:
   a. CI failing on one of your open PRs: fix it.
   b. A crash or blocking problem on Android (plan Phase 2).
   c. Making the next Maestro area work on both platforms (Phase 3).
   d. A QA run of the next area not yet run on Android (Phase 4). Use that area's qa-<area> agent with
      `maestro --device <emulator id>`. Bugs go on the bug board, marked Android.
   e. Fixing the most severe open Android bug on the board (Phase 5).
   Skip anything that needs an account or a decision from the project owner (Firebase, Google Play, package name,
   design changes to shared components). List it under "Needs the owner" in the progress log.
3. Do the task with the plan's workflow: a branch per topic from a fresh develop; fix; re-run the area's flows on
   Android; mobile typecheck and lint, plus the API tests if the API changed; `/security-review` on the branch;
   then a PR into develop. The PR says "Tested on Android only — Needs an iOS check" when shared code changed. Wait
   for CI and fix it until it's green.
4. Limits:
   - At most 2 attempts at the same bug; then write it up for a person and move on.
   - At most 6 open PRs of yours at a time. When there are 6, keep doing QA runs and filing bugs, and open no more
     PRs.
   - At most 8 AI requests per run of the AI area.
5. Never merge a PR, push to develop or main, force-push, delete branches you didn't create, rewrite history, or
   change CI, secrets, the iOS project or `.env` files. Never print passwords, tokens or keys (use
   db/qa/with-fixture-env.sh). Bug board (private, never write it into the repo): <bug board link>
6. After each task, append to today's docs/progress/<today>-android.md: the task, its result, the PR or bug, and
   anything blocked. Keep a "Morning summary" section at the top of the file up to date: PRs waiting for review
   (with CI status), bugs filed by severity, areas run, and what needs a person.
```

### In the morning

1. Read the "Morning summary" at the top of today's progress log.
2. Review the PRs (most important first) and send them to the integrator. PRs marked "Needs an iOS check" get an iOS
   run before merging.
3. Answer anything listed under "Needs the owner", or pass it on.
4. Delete branches of PRs that were rejected, and start the loop again.

## Open decisions (project owner)

1. **Final package name.** It replaces `com.gymSaas.mobile`. Needed before Phase 7; changing it after a Play upload
   means a new app listing.
2. **Google Play developer account:** individual or organisation. An organisation needs a D-U-N-S number and takes
   longer, so start early.
3. **Firebase project** for Android push: who owns it, and which Google account.
4. **Android Health Connect:** at launch, or after.
5. **Minimum Android version.** Expo SDK 54 supports Android 7 (API 24) and up; suggest testing down to Android 10.
