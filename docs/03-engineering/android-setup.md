# Android development setup

How to set up a machine to build the FitOps member app for Android, run it on an emulator, and run the Maestro QA
flows against it. The plan for the Android work (phases, workflow, who does what) is in
[`docs/implementation/android-plan.md`](../implementation/android-plan.md).

You run everything on your own machine: Postgres and Redis in Docker, the API, Metro, and the Android emulator. You
don't need the web or admin apps for Android QA.

## Which computer

| OS | Works? | Notes |
|---|---|---|
| **macOS** (Apple silicon or Intel) | Best | Everything runs natively. A Mac can also run the iOS Simulator later. |
| **Linux** (Ubuntu 22.04+) | Good | Needs hardware virtualisation (KVM) for a fast emulator. |
| **Windows 11** | Works, with more setup | The repo's scripts are bash. Use WSL2 (Ubuntu) for the repo, Docker and the scripts, and run the Android emulator on Windows. See [Windows notes](#windows-notes). |

Hardware: 16 GB of RAM or more (Docker, the API, Metro and an emulator together use about 8–10 GB), about 40 GB of
free disk, and a CPU with virtualisation turned on.

## Accounts and access you need first

Ask the project owner for these. None of them go in the repository, which is public.

| What | Why | Needed for |
|---|---|---|
| GitHub access to `Jeeeyk1/Multi-tenant-Gym-Saas` (write) | Branches and pull requests | Day 1 |
| A Claude Code seat | Runs the QA agents and the fix work | Day 1 |
| The **bug board** link, shared with your claude.ai account | Where QA agents record bugs | Phase 4 |
| An AI key for local use (Groq, with a monthly spend limit) | Only for the AI features (coach chat, meal ideas, workout plans) | Phase 4, AI area |
| Cloudinary test credentials (or your own free account) | Photo uploads (meal photos, PR photos, gym logo) | Phase 4 |
| An invite to the Expo organisation | Cloud builds (EAS) and push notification credentials | Phase 6–7 |
| Google Play Console access | Internal testing track | Phase 7 |

## 1. Install the tools

| Tool | Version | Install |
|---|---|---|
| Git | any recent | macOS: comes with Xcode Command Line Tools (`xcode-select --install`). Linux: `apt install git`. |
| Node.js | **22** (the repo's `.nvmrc`) | Use [nvm](https://github.com/nvm-sh/nvm): `nvm install 22 && nvm use 22`. |
| pnpm | **9** (the repo's `packageManager`) | `corepack enable && corepack prepare pnpm@9.0.0 --activate` |
| Docker | Docker Desktop (macOS, Windows) or Docker Engine (Linux) | For Postgres and Redis. |
| Java | **JDK 17** | macOS: `brew install --cask zulu@17`. Linux: `apt install openjdk-17-jdk`. Android Studio's bundled JDK also works. Maestro needs Java 17+ too. |
| Android Studio | latest stable | [developer.android.com/studio](https://developer.android.com/studio). Includes the SDK and the emulator. |
| Maestro | latest | `curl -fsSL "https://get.maestro.mobile.dev" \| bash` |
| Claude Code | latest | [claude.com/claude-code](https://claude.com/claude-code) |

### Android SDK

In Android Studio, open **Settings → Languages & Frameworks → Android SDK**:
- **SDK Platforms:** Android 15 (API 35). Android 16 (API 36) too if it's listed.
- **SDK Tools:** Android SDK Build-Tools, Android SDK Command-line Tools, Android Emulator, Android SDK
  Platform-Tools.

Then set the environment variables in your shell profile (`~/.zshrc` or `~/.bashrc`):

```bash
# macOS
export ANDROID_HOME="$HOME/Library/Android/sdk"
# Linux
# export ANDROID_HOME="$HOME/Android/Sdk"
export PATH="$PATH:$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin"
export JAVA_HOME="$(/usr/libexec/java_home -v 17)"   # macOS; on Linux point it at your JDK 17
```

Open a new terminal and check: `adb --version`, `emulator -list-avds`, `java -version` (17), `maestro --version`.

### Emulator

In Android Studio, open **Device Manager → Create device**:
- Device: **Pixel 8**.
- System image: **API 35, "Google Play"** (arm64 on Apple silicon, x86_64 on Intel and Linux). The Google Play image
  matches real phones best (Google password manager, Play services).
- Name it `FitOps_Pixel8_API35`.

Start it from Device Manager, or from a terminal with `emulator -avd FitOps_Pixel8_API35`.

## 2. Get the code and the local stack running

```bash
git clone https://github.com/Jeeeyk1/Multi-tenant-Gym-Saas.git multi-tenant-gym
cd multi-tenant-gym
git checkout develop
./scripts/setup-local.sh --seed      # installs, starts Postgres + Redis, migrates, loads the DEVGYM fixtures
```

`setup-local.sh` never overwrites an existing `.env`. Open `.env` at the repo root and fill in only what you were given
(the AI key, Cloudinary). Everything else works with the defaults the script writes.

Start the API (port 9001):

```bash
pnpm --filter @gym-saas/api dev
```

Check it with `curl http://localhost:9001/api/v1/health`.

## 3. Build and run the app on the emulator

Android's native project (`apps/mobile/android/`) is **not** committed. Expo generates it on the first build.

```bash
cd apps/mobile
cp .env.example .env.local        # once; the defaults point at localhost:9001
npx expo run:android --port 9005  # first build takes 5–15 minutes
```

The emulator reaches your computer's `localhost` only through port forwarding. Run this after every emulator start
(the app reads the API on 9001 and Metro on 9005):

```bash
adb reverse tcp:9001 tcp:9001
adb reverse tcp:9005 tcp:9005
```

After the first build you only need Metro: `npx expo start --port 9005 --dev-client`, then open the app on the
emulator. Rebuild with `npx expo run:android --port 9005` whenever a native dependency or `app.json` changes.

Sign in with gym code `DEVGYM` and a fixture member. The fixture logins are in `db/seeds/005_dev_fixtures*.sql`,
or run any command through `db/qa/with-fixture-env.sh` and it sets `QA_EMAIL` and `QA_PASSWORD` for you without
printing them.

## 4. Run a QA flow

```bash
adb devices                       # shows the emulator's id, usually emulator-5554
cd apps/mobile
../../db/qa/with-fixture-env.sh 'maestro --device emulator-5554 test .maestro/auth-onboarding \
  -e EMAIL="$QA_EMAIL" -e PASSWORD="$QA_PASSWORD" -e GYM_CODE=DEVGYM \
  --test-output-dir ../../.qa-output/android-auth-onboarding'
```

The flows were written on iOS. Expect some to fail on Android until Phase 3 of the plan makes them work on both.

## Android gotchas

- **Ports:** `adb reverse` is lost when the emulator restarts. If the app shows a red "could not connect to
  development server" screen, or sign-in can't reach the server, run both `adb reverse` lines again.
- **Back button:** Android has a system back button and gesture. Flows can use Maestro's `back`; check that every
  screen handles it (closes the sheet, doesn't leave the app by accident).
- **System dialogs differ from iOS:** Google password manager ("Save password?"), the notifications permission
  (Android 13+), the camera permission. Handle them in `subflows/dismiss-*.yaml` so flows pass on both platforms.
- **Keyboard:** screens use `KeyboardAvoidingView` with no behaviour on Android. Check that inputs and buttons
  aren't hidden behind the keyboard.
- **Edge-to-edge:** Android 15 draws apps behind the status and navigation bars. Check that headers and the tab bar
  aren't covered.
- **HealthKit is iOS-only.** The app loads it lazily, so Android must simply hide the health features. Android
  Health Connect is a separate, later decision.
- **Push notifications** need a Firebase project and Google's FCM credentials, which aren't set up yet. Until
  Phase 6, Android can't receive pushes, so don't file that as a bug.
- **Slow emulator:** turn on hardware acceleration, give the emulator 4 GB of RAM, and close other emulators.

## Windows notes

- Install WSL2 with Ubuntu, and Docker Desktop with the WSL2 backend. Clone the repo inside WSL
  (`~/multi-tenant-gym`), not under `C:\`, and run Node, pnpm, the scripts and the API from WSL.
- Install Android Studio and run the emulator on Windows. The `adb` server runs on Windows; from WSL, use the
  Windows `adb.exe`, or set `ADB_SERVER_SOCKET` to the Windows host so WSL's `adb` and Maestro see the emulator.
- `npx expo run:android` builds with the Windows SDK. Run it from a Windows terminal in a Windows-side clone, or
  build once with EAS (`test-apk` profile) and install the APK with `adb install`.
- If this gets in the way, a Mac or a Linux machine is the faster path.
