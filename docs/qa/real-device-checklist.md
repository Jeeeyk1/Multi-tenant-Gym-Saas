# Real-device checklist (E6)

What the simulators and emulators can't test. Run it on one iPhone (TestFlight or an EAS `test` build) and one
Android phone (`test-apk` build), both pointed at the test environment, signed in as a test member of the test gym.
Record each run in `docs/qa/runs/<date>-real-device-<ios|android>.md` with the build, phone model and OS version,
and file failures on the bug board with platform "iPhone <model>, iOS <version>" or "<phone>, Android <version>".

Result for each check: **pass**, **fail (BUG-NNNN)** or **not tested (reason)**.

## Push notifications

| Id | Check | Result |
|----|-------|--------|
| RD-P01 | First launch asks for notification permission at a sensible moment, and "Don't allow" doesn't break anything | |
| RD-P02 | A staff announcement arrives as a push with the app closed; tapping it opens the announcement | |
| RD-P03 | A chat message (direct mention or a joined channel) arrives as a push; tapping opens the channel | |
| RD-P04 | A join request approval arrives as a push on the device registered at that gym | |
| RD-P05 | Signing out stops pushes for that account on this phone | |
| RD-P06 | The attendance reminder arrives on the expected day (member-features Feature 4), if enabled for the gym | |

## Camera and photos

| Id | Check | Result |
|----|-------|--------|
| RD-C01 | Staff scan a member's check-in QR with the camera: one tap, quick focus, works in gym lighting | |
| RD-C02 | Camera permission denied, then allowed in Settings: the app recovers without a restart | |
| RD-C03 | Meal photo from the camera: the estimate arrives and the meal keeps the photo | |
| RD-C04 | PR submission with a camera photo uploads on mobile data | |

## Workouts on a real phone

| Id | Check | Result |
|----|-------|--------|
| RD-W01 | Rest timer keeps counting with the screen locked, and the alert sounds and vibrates at zero | |
| RD-W02 | A workout survives the app being swiped away mid-session and resumes on reopen | |
| RD-W03 | Haptics on set completion, finishing a workout and badge popups feel right (not too many) | |
| RD-W04 | iOS: HealthKit asks for permission once; a finished workout appears in Apple Health with the right type and time | |
| RD-W05 | iOS: calories and heart rate from HealthKit show on the session when the watch recorded them | |

## Connection and lifecycle

| Id | Check | Result |
|----|-------|--------|
| RD-N01 | Airplane mode, then open the app: the member stays signed in and sees a clear offline state (BUG-0013) | |
| RD-N02 | Lose the connection while logging a meal, then retry: one meal is saved, not two (BUG-0011) | |
| RD-N03 | Switch between Wi-Fi and mobile data mid-chat: messages keep arriving | |
| RD-N04 | Leave the app in the background for an hour, then return: data refreshes and no sign-in is needed | |
| RD-N05 | Slow connection (iOS Network Link Conditioner, or a weak signal): loading states show, nothing hangs | |

## Look and feel on the device

| Id | Check | Result |
|----|-------|--------|
| RD-L01 | The app icon, splash and mascot look right on the home screen and while launching | |
| RD-L02 | Largest system text size: Home, Train, Nutrition, Chat and Me stay readable | |
| RD-L03 | Light and dark mode with the gym's own colours | |
| RD-L04 | Scrolling, sheets and the tab bar feel smooth (no visible stutter) on a mid-range phone | |
| RD-L05 | Battery and heat after a 60-minute workout with the screen mostly off | |
