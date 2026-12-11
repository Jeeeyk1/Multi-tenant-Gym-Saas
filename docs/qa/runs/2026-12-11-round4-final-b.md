# QA round 4 final (b): regression at the default text size — 2026-12-11

## Run 1

- **Build:** `fix/qa-round-4@9bbf691` (not merged; debug build, Metro on 9005 serving the worktree, API on 9001)
- **Device:** iPhone 17 Pro simulator "FitOps UX", iOS 26.4, text size large, dark mode. A second QA agent ran other
  areas on the other simulator at the same time.
- **Who:** QA agent following `qa-auth-onboarding`, `qa-checkin-home`, `qa-chat-community` and `qa-staff-mobile`,
  2026-12-11 between 4:25 and 5:20 pm device time
- **Accounts:** the fixture member, staff, trainer and owner (the trainer and owner through the flows' scripts and the
  API only), and one throwaway member `qa+r4fb@example.com` registered by the owner with an expiry date and no plan,
  activated through the API with a token planted in the local DB, for flow 03. It was removed through the owner API
  at the end.
- **Why:** shared components changed at the accessibility sizes only (`Button`, `PrimaryButton`, `ScreenHeader`,
  `StaffHeader`, `SlideToConfirm`, `DockTabBar`, a `TextInput` wrapper), and the gym code screen now scrolls. This run
  checks that nothing changed at the default size. Scripted flows only, no exploration, no AI requests.

### Scripted flows

| Flow | Result |
|------|--------|
| auth-onboarding/01-sign-in | pass |
| auth-onboarding/02-stay-signed-in-and-sign-out | pass |
| auth-onboarding/03-onboarding (throwaway member) | pass |
| checkin-home/01-home-and-qr | pass |
| checkin-home/02-self-check-in-and-out | pass |
| checkin-home/03-staff-check-in | pass |
| checkin-home/04-whos-here-visibility | pass |
| chat-community/01-send-message | pass |
| chat-community/02-join-and-leave-channel | pass |
| chat-community/03-report-and-block | pass after a flow fix (failed twice before it, see below; passed 3 of 3 after) |
| chat-community/04-announcements | pass |
| staff-mobile/01-dashboard-and-tools | pass |
| staff-mobile/02-find-member | pass |
| staff-mobile/03-manual-check-in | pass |
| staff-mobile/04-post-announcement | pass |

### chat-community/03: test timing, not an app regression

- First run: after blocking the trainer, the `Back` tap didn't leave the General thread, so `Me` wasn't found.
  Rerun: it got further and stopped on Blocked people after `Unblock` (`"No one blocked"` still visible after three
  `Back` taps).
- Cause: the "Blocked Dev Trainer" toast (with Undo), and the "Unblocked Dev Trainer" toast, show at the top of the
  screen over the header for a few seconds, covering the Back button. A tap there lands on the toast. When the flow
  waited for the toast to go, or Back was tapped by hand a few seconds later, Back worked every time (thread → Chat,
  Blocked people → Me). `Toast` and the block/unblock code in `ChatThread` and `blocked-users` didn't change in this
  round, and `ScreenHeader` renders exactly as before at the default size (its new stacked layout only applies at the
  accessibility sizes), so this isn't a regression. Round 4-b passed this flow because the tap happened to miss the
  toast.
- **Flow change:** `03-report-and-block.yaml` now waits (up to 15 s) for "Blocked Dev Trainer" to disappear before
  the first `Back`, and for "Unblocked Dev Trainer" to disappear before the `Back` on Blocked people.

No bugs filed.

### Notes

- Not filed, for the person who launched the run to decide: the block/unblock toasts cover the header's Back button
  for their duration (longer for the block toast, which carries Undo). Existing behaviour, not a regression.
- Clean-up: deleted from the local DB the "QA flow in a channel" message, the archived "QA Flow channel …", three
  archived "QA Flow notice" / "QA Flow staff notice" announcements, and 13 soft-deleted flow messages from the fixture
  member and trainer in General (with their reports). The member blocks nobody; no check-ins are open; no `qa+`
  accounts are left.
- Not run: `db/qa/scenarios.ts clean`; this run didn't change workout or meal history.
- Left the member signed in on Home, the app in dark mode, text size large. Screenshots deleted.
