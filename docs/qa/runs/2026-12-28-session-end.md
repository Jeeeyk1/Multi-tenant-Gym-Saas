# Session-end and staff AX5 fixes re-test — 2026-12-28

## Run 1: BUG-0240 to BUG-0245, and regression at the default size

- **Build:** `fix/app-session-end@73fda938` (develop plus the BUG-0240 to BUG-0245 fixes, not merged). Metro on 9005
  served the `session-end` worktree. The API on 9001 ran develop from the develop checkout, so it doesn't have the
  BUG-0245 fix. The `db/qa` wrappers ran from the develop checkout.
- **Device:** iPhone 17 Pro simulator "FitOps UX", iOS 26.4 (UDID 001BA59B…), dark appearance
- **Who:** `qa-auth-onboarding` agent, with the `qa-staff-mobile` checks for the staff screens, 2026-12-28 from
  20:35 local time

### Setup

- Credentials came from `db/qa/with-fixture-env.sh` and, for the throwaway members, `db/qa/throwaway-member.ts`.
  They reached Maestro only as `-e` values. Maestro's console output went through a filter that masks the passwords
  and every `Input text` line. Every Maestro command passed `--udid` and ran under a time limit. Ad-hoc flows,
  scripts, Maestro output and screenshots were kept in the session scratchpad, outside the repo.
- The session-end checks ran as ad-hoc flows. Each flow used a new throwaway member created by
  `throwaway-member.ts`. Staff suspended and reactivated the member through the API, and the owner removed them,
  from Maestro `runScript` steps that never logged a token. Sign-ins were spaced at least 30 s apart for the shared
  rate limit.
- AX5 is `content_size accessibility-extra-extra-extra-large`. Each AX5 pass started from a relaunch. The default
  size is `large`.
- Data, all removed afterwards:
  - "QA Inactive Quarterly Plan" (Custom, 90 days, ₱4,200) was created by the owner through the API and deleted in
    the local database, because the API has no plan delete.
  - "QA Desk Member Alexandria Montgomery" (`qa+ax5desk@example.com`) was registered by the owner and renewed once
    by staff on the QA plan, so Renewals and member detail had long names. The owner deleted the member through the
    API, which also removed the renewal.
  - Thirteen throwaway members: twelve for the session-end flows (including two first runs of the removal case,
    which needed a flow fix) and one for the auth-onboarding folder. All were removed.
  - The archived "QA Flow staff notice" from staff-mobile/04 was purged from the database.
  - No fixture data was hidden or changed.

### BUG-0240: session end (throwaway members, each case twice)

| Check | Result |
|-------|--------|
| Suspended on Home, then pull to refresh: "Join your gym" with "Your session has ended. Sign in again.", no stale Home | pass, 2 of 2 |
| Suspended on Home, then the Chat tab: the same notice, no "Couldn't load chat" | pass, 2 of 2 |
| Removed by the owner, then pull to refresh on Home: the same notice | pass, 2 of 2 (the member was on Me first; Me has no pull to refresh, so the flow went back to Home) |
| A General thread open when suspended: the socket ends and the app signs out on its own, no "Reconnecting" toast | pass, 2 of 2 (no tap after the suspension) |
| A General thread open when removed: the same | pass, 2 of 2 |
| Reactivated, then signed in again from the gym code screen: Home shows and the notice is gone | pass, 4 of 4; Chat then loads, 2 of 2 |
| After a removal, the fixture member signs in from that screen: their own Home and Me, nothing from the removed account | pass, 2 of 2 |
| A normal Sign out on Me after signing in again: gym code screen without the notice | pass, 2 of 2 |
| Sign out on Me with the network off or the API unreachable | not tested (the simulator shares the host's network and the API is shared, so neither can be cut for this simulator alone) |
| A brief network failure during an active session keeps the app signed in | not tested (same reason) |
| Normal sign-in and sign-out; reopening while signed in stays signed in | pass (auth-onboarding 01 and 02) |

### Staff screens at AX5 (staff, twice each)

| Check | Result |
|-------|--------|
| BUG-0241: AI assistant empty state starts under the header, Back and the title whole; it scrolls to the last suggestion; the plan notice and the composer are on screen; Back works | pass, 2 of 2 (DEVGYM's plan has no AI, so the composer is paused and no AI request was sent) |
| BUG-0242: Plans, "QA Inactive Quarterly Plan" whole with the price under it | pass, 2 of 2 |
| BUG-0242: Renewals, "QA Desk Member Alexandria Montgomery" whole with the amount under it | pass, 2 of 2 |
| Renewals: the plan and payment line | fail (BUG-0246, 2 of 2: "QA Inactive Quart…", and the payment method doesn't show) |
| BUG-0243: member detail Status card, each pair on its own full-width row, month names whole | pass, 2 of 2 each for Dev Member ("November 26, 2027") and the QA member ("December 28, 2026") |
| BUG-0244: the hint on an empty Plans or Badges list | not tested (DEVGYM's only plan and custom badge are fixture data shared with another session; with items listed the hint keeps its margins at AX5 and the default size) |

### Default size

| Check | Result |
|-------|--------|
| AI assistant empty state centred, without scrolling | pass |
| Plans and Renewals: the price beside the name | pass |
| Member detail Status card in two columns | pass |
| The Plans and Badges hint above the list | pass |

### BUG-0245 (API)

Not tested live. It's covered by unit tests (`plan.dto.spec.ts` on this branch). The API on 9001 runs develop, which
doesn't have the fix. Its status is unchanged.

### Regression (default size)

| Flow | Result |
|------|--------|
| auth-onboarding/01–07 (through `throwaway-member.ts`) | pass, 7 of 7 |
| staff-mobile/01–04 | pass, 4 of 4 |
| chat-community/01-send-message | pass |
| chat-community/03-report-and-block | pass |

### Bugs

| Id | Severity | Result |
|----|----------|--------|
| BUG-0240 | medium | fixed (`fixedIn: fix/app-session-end@73fda938`, with a note and screenshots) |
| BUG-0241 | medium | fixed (`fixedIn: fix/app-session-end@73fda938`) |
| BUG-0242 | low | fixed (`fixedIn: fix/app-session-end@73fda938`) |
| BUG-0243 | low | fixed (`fixedIn: fix/app-session-end@73fda938`) |
| BUG-0244 | low | open, with a note: the empty case not tested |
| BUG-0245 | low | open, with a note: not tested live, covered by unit tests |
| BUG-0246 | low | new: Staff Renewals at AX5, the plan and payment line is cut to one line |

### Notes

- **Debug toast:** the debug build's "Open debugger" toast sometimes swallowed the first tab tap after signing in,
  as in earlier runs. The ad-hoc flows retry tab taps. It only happens in dev builds, so it wasn't filed.
- **Me and session end:** Me has no pull to refresh, so a member who stays on Me after a removal keeps seeing it
  until their next action elsewhere. That matches the BUG-0240 expectation (the next pull to refresh or the Chat
  tab), so it wasn't filed.
- **BUG-0246 cause (suspected):** in `apps/mobile/src/app/(staff)/renewals.tsx`, the meta `Text` has
  `numberOfLines={1}` without `expandAtLargeText`.
- **Clean-up:** the QA plan, the QA member and their renewal, every throwaway member and the archived QA notice were
  removed. No open check-ins, `qa+` accounts or "QA" plans or announcements are left. The text size is back to
  `large`, and the app is signed in as the fixture member.
- No secret was printed. Passwords went only through `db/qa/with-fixture-env.sh` and `-e`, with the console output
  masked. No `.env` file, the seed, or Maestro's `commands.json` or `maestro.log` was read.

## Run 2: BUG-0246 re-test

- **Build:** `fix/app-session-end@b2c3c52f` (has the BUG-0246 fix `56195937`). Metro on 9005 served the
  `session-end` worktree. API on 9001. The `db/qa` wrappers ran from the develop checkout.
- **Device:** iPhone 17 Pro simulator "FitOps UX", iOS 26.4 (UDID 001BA59B…), dark appearance
- **Who:** `qa-staff-mobile` agent, 2026-12-28 from 21:40 local time

### Setup

- Credentials came only from `db/qa/with-fixture-env.sh` and reached Maestro as `-e` values. Every Maestro command
  passed `--udid` and ran under a time limit. Ad-hoc flows, the setup script and output were kept in the session
  scratchpad.
- Data, all removed afterwards: the owner created the plan "QA Extended Quarterly Premium Access Plan" (Custom,
  90 days, ₱4,200) and registered "QA Renewal Member" (`qa+b246@example.com`); staff renewed them on that plan,
  paid GCash, through the API. The owner deleted the member through the API, which removed the renewal, and the
  plan was deleted in the local database, because the API has no plan delete.

| Check | Result |
|-------|--------|
| AX5, staff Renewals: the plan and payment line wraps in full ("QA Extended Quarterly Premium Access Plan · GCash") | pass, 2 of 2 (a relaunch before each) |
| Default size: the same line stays on one line, cut off at the end, as before | pass, before and after the AX5 passes |

### Bugs

| Id | Severity | Result |
|----|----------|--------|
| BUG-0246 | low | fixed (`fixedIn: fix/app-session-end@56195937`, with a note) |

### Notes

- **Clean-up:** no `qa+` accounts, "QA" plans or orphaned renewals are left. The text size is back to `large`, and
  the app is signed in as the fixture staff account.
- No secret was printed. No `.env` file, the seed, or Maestro's `commands.json` or `maestro.log` was read.

## Run 3: sign-out re-check after the push and per-account clean-up change

- **Build:** `fix/app-session-end@9b8b9b09` (has `58d7be60`: sign-out sends the push token with the logout call,
  401s and socket refusals with no stored session no longer end the session, the timer-only workout is dropped when
  nobody is signed in, and the query cache is cleared). Metro on 9005 served the `session-end` worktree. The API on
  9001 ran develop, so the server-side push clean-up and the logout `pushToken` (`d2c23f18`) weren't live; they're
  covered by integration tests. The `db/qa` wrappers ran from the develop checkout.
- **Device:** iPhone 17 Pro simulator "FitOps UX", iOS 26.4 (UDID 001BA59B…), dark appearance, default text size
- **Who:** `qa-auth-onboarding` agent, 2026-12-28 from 21:55 local time

### Setup

- Credentials came only from `db/qa/with-fixture-env.sh` and `db/qa/throwaway-member.ts`, and reached Maestro as
  `-e` values. The console output was masked. Every Maestro command passed `--udid` and ran under a time limit.
  Ad-hoc flows and output were kept in the session scratchpad.
- Checks 1 and 2 used a new throwaway member for each pass. In check 2, staff suspended and reactivated the member
  through the API, from a Maestro `runScript` that never logged a token. Check 3 used the fixture member.
- Data: six throwaway members (two for check 1, two for check 2, one for auth-onboarding, and one run of check 2
  that stopped at a flow parse error before signing in). All were removed. No fixture data was changed.

### Checks (twice each)

| Check | Result |
|-------|--------|
| Manual sign-out from Me with chat live (a General thread open until "Online", then the channel list): the gym code screen shows no "Your session has ended" during a 30 s wait | pass, 2 of 2 |
| The same after a second sign-out (the throwaway member, with the Chat tab open) | pass, 2 of 2 |
| Signing in again as a different account from that screen (fixture member, then the throwaway member, then the fixture member again): Me shows only that account ("QA Throwaway" with no "Dev Member", and the other way round) | pass, 2 of 2 |
| Suspended on Home, then pull to refresh: "Join your gym" with "Your session has ended. Sign in again." | pass, 2 of 2 |
| Reactivated, then signed in again: Home without the notice; a normal sign-out afterwards shows no notice | pass, 2 of 2 |
| Timer-only workout (Train > Start workout > Timer only > Cardio), Train shows "Workout in progress, Cardio", then sign out and sign in again as the same member without clearing app data: no "Workout in progress" on Home or Train, and Start workout is offered | pass, 2 of 2 |
| The "Still working out?" idle notification is cancelled on sign-out | not tested (a scheduled local notification can't be listed from outside the app on the simulator, and it fires only 25 minutes after the start; in the code, sign-out runs `clearTimers`, which cancels it) |
| Push token removed on sign-out (the logout `pushToken`) and the server-side clean-up | not tested (push isn't testable on the simulator, and the API on 9001 doesn't have the change; covered by integration tests) |

### Regression (default size)

| Flow | Result |
|------|--------|
| auth-onboarding/01–07 (worktree flows, through `throwaway-member.ts`) | pass, 7 of 7 |
| chat-community/01-send-message | pass, 2 of 2 |

### Bugs

None new. No bug's status changed.

### Notes

- **Flow fixes (ad-hoc flows only):** the channel row's label is "General, 28 members", the sheet option is
  "Timer only. Cardio, yoga and other timed sessions" and Train's card is "Workout in progress, Cardio, tap to
  resume", so the selectors need a regex. After a sign-in with `clearKeychain`, Timer only shows the iOS Health
  Access sheet ("Don’t Allow", then "OK"). A flow that starts a timer has to handle it.
- **Debug toast:** as in earlier runs, a tab tap after sign-in sometimes needed one retry.
- **Clean-up:** no `qa+` accounts are left, and chat-community/01 removed its message. Two "QA flow in a channel"
  messages from 2026-12-23 are still in the database. They came from another session and weren't touched. The text
  size is `large`, and the app is signed in as the fixture member.
- No secret was printed. No `.env` file, the seed, or Maestro's `commands.json` or `maestro.log` was read.
