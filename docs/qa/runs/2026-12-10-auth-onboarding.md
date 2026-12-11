# Sign-in, account access and onboarding test runs — 2026-12-10

## Run 1: first run

- **Build:** `test/qa-new-areas@4710331` (latest develop plus the new QA agent files; no app changes)
- **Device:** iPhone 17 Pro simulator, iOS 26.4 (Metro on 9005, API on 9001 from this worktree)
- **Who:** `qa-auth-onboarding` agent, 2026-12-10 between 15:45 and 17:45 Manila time

First run for this area, so the flows are new: `01-sign-in`, `02-stay-signed-in-and-sign-out` and
`03-onboarding` in `apps/mobile/.maestro/auth-onboarding/`. 03 resets its member's onboarding through the API
(`scripts/reset-onboarding.js`) so it can run again.

Accounts: the fixture member (flows 01 and 02), staff, trainer and owner (sign-in checks only, nothing changed), and
three throwaway members registered by the owner through the API (`qa+onb`, `qa+susp`, `qa+act` at example.com).
Invite and reset emails can't be read locally (`emailSent: false`), so activation and reset tokens were planted in
the local database (a known token's SHA-256 written to the invite or reset row) and the links opened in the app with
`gymSaasMobile://activate?token=…`. Expired status was set in the database, the way `MembershipExpiryJob` does it.
All throwaway members were removed at the end (owner API; the anonymised login left by Delete account from the local
DB). The fixture member stays on scenario `clean`.

| Check | Result |
|-------|--------|
| Flow 01: wrong code "QANOPE" shows "Code not found"; lowercase "devgym" accepted; sign in → Home | pass |
| Flow 02: reopen stays on Home; Sign out on Me → gym code screen; reopen stays signed out | pass (after flow fixes, see notes) |
| Flow 03: throwaway member through every onboarding step (kg ↔ lb switch, goal weight check) → Home with 2,270 kcal left | pass |
| Gym code: spaces trimmed, empty field keeps Continue disabled | pass |
| Gym code: suspended gym ONEFITNESS | pass (API "Code not found") |
| Gym code: organisation code "dev-org" | fail (BUG-0049) |
| Sign in: wrong password and unknown email give the same message | pass |
| Sign in: empty fields | pass ("Please fill in all fields") |
| Sign in: email in capitals, code in lowercase | pass |
| Sign in: 200-character password | pass (401 like any wrong password) |
| Sign in: unactivated account | pass (401) |
| Sign in: staff → staff Dashboard | pass |
| Sign in: trainer → More → Switch to member view → member onboarding | pass |
| Sign in: suspended member | pass ("Your account has been suspended. Contact your gym.") |
| Sign in: expired member (§13) | fail (BUG-0046: blank black screen, 3 times) |
| Sign in button disabled while signing in | pass (code and spinner) |
| Forgot password: known and unknown email both 204; the app's confirmation doesn't say which | pass |
| Password reset completes (API, planted token): new password works, old fails, other sessions revoked; token single use | pass |
| Owner registers a member: no token in the response | pass |
| Activation in the app: valid password → "Account activated!" | pass |
| Activation: mismatch | pass ("Passwords do not match.") |
| Activation: 74-character password | fail (BUG-0050, twice) |
| Activation: used or invalid token | pass for the message; no way out of the screen (noted on BUG-0047) |
| Sign in straight after activating | fail (BUG-0047, twice) |
| Activate screens layout | fail (BUG-0052) |
| Session: 17 minutes idle, then using the app refreshes the token silently | pass |
| Session: offline with an expired token (BUG-0013) | not tested (needs the shared API stopped) |
| Onboarding: back keeps answers; age and height limits | pass |
| Onboarding: weight limits | not tested cleanly (typing landed in Height, BUG-0048) |
| Onboarding: unit switch kg → lb → kg | fail (BUG-0051: 84 becomes 84.01 and is saved) |
| Onboarding: keyboard and fields | fail (BUG-0048) |
| Onboarding: Not now on consent, active member | pass (Home with "Set up your plan", no consent saved) |
| Onboarding: Home afterwards (name, kcal left, weight card) | pass |
| Delete account: what's deleted and kept, confirm alert, wrong password message | pass |
| Delete account: signed out, sign-in fails, DB anonymised (login, DELETED membership, profile gone, no live sessions) | pass |
| Real emails, push, Face ID, password autofill beyond "Not Now" | not tested (simulator) |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0046 | high | An expired member gets a blank black screen after signing in or reopening the app |
| BUG-0047 | medium | After activating in the app, Sign in opens a login screen with no gym code and fails with the raw message "gymCode should not be empty" |
| BUG-0048 | medium | Onboarding numbers step: with the number pad open, Current weight sits under the Continue button, so tapping it types into Height |
| BUG-0049 | medium | Member app accepts an organisation code (e.g. dev-org) and then says "Wrong email or password" for the right password |
| BUG-0050 | low | Set your password: a password over 72 characters shows the raw API message |
| BUG-0051 | low | Onboarding: switching kg to lb and back changes the typed weight (84 becomes 84.01) and the changed value is saved |
| BUG-0052 | low | Activate screens: the title and check mark are clipped at the top and the Sign in button is squeezed around its label |

### Notes

- Flow fixes while writing them: on Me, `scrollUntilVisible` never found "Sign out" (the screen keeps re-rendering),
  so flow 02 scrolls three times and taps; a "New ... badge" sheet can cover Home after a relaunch, so flow 02 waits
  for either and dismisses it. Maestro's JS has no `atob`, so the reset script decodes the token by hand.
- Seen once, not filed: during exploration the app went back to the gym code screen about 26 minutes after signing in
  as a throwaway member. No refresh token was rotated or revoked at that moment, and a 17-minute idle test afterwards
  refreshed normally. Possibly a Metro reload while the API (`nest --watch`) restarted.
- Secure text fields are blank in simulator screenshots (iOS hides them); the accessibility tree shows the dots.
- Right after onboarding, Home shows "Time for your weekly weigh-in" although the member just entered their weight.
  Not filed; worth a product decision.
- Docs disagree on suspended sign-in: `docs/02-domains/member.md` and the identity table say login is allowed, while
  identity.md's error cases and api-security.md say `403 MEMBERSHIP_SUSPENDED`. The app follows the 403.
- Outside this area, for `qa-staff-mobile`: the staff and trainer Dashboards show "Total members 0", and staff More
  rows are read with icon glyphs (", Switch to member view, ").
- iOS offered "Save Password?" after activation and after sign-in; dismissed with Not Now.
