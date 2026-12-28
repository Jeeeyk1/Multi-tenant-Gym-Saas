# Sign-in, account access and onboarding test runs — 2026-12-23

## Run 1: release-candidate regression

- **Build:** `qa/rc-2026-12-23@f0eaf9e` (develop at f0eaf9e; API on 9001 and Metro on 9005 from this worktree)
- **Device:** iPhone 17 Pro simulator "FitOps UX", iOS 26.4. A second QA agent used the other simulator at the
  same time.
- **Who:** `qa-auth-onboarding` agent, 2026-12-23 between 00:35 and 01:15 device time

A regression run for the beta bar: every scripted flow, then exploration of what changed since 2026-12-11 (sign-in
429 codes, refresh `TOKEN_SUPERSEDED`, lower-case emails, staff invitations, the 72-character password limit).

Accounts: the fixture member (flows 01, 02 and 04; one API sign-in and sign-out), the fixture staff user (staff app
sign-in), the fixture owner (API only), four throwaway members from `db/qa/throwaway-member.ts` (flows 03 and 07
twice, the refresh checks, the lockout) and, registered or invited by the owner, `qa+rccase` (registration with
capitals, activation in the app, the password-length checks, invited as trainer) and `qa+rcstaff1` / `qa+rcstaff2`
(staff invitations). Activation, reset and invitation tokens were planted in the local DB as before. Everything was
removed at the end (owner API, then the local DB for the soft-deleted rows). No fixture account was changed.

### Flows

No flow changes were needed.

| Flow | Result |
|------|--------|
| 01-sign-in | pass (failed on the first try only because Metro was still building the bundle past the 30 s wait) |
| 02-stay-signed-in-and-sign-out | pass (same as 01) |
| 03-onboarding | pass (failed once: "Let's go" didn't advance; passed on the re-run, see Notes) |
| 04-wrong-password | pass |
| 05-forgot-password | pass |
| 06-activation-link | pass |
| 07-delete-account | pass (failed once, only because 03 hadn't onboarded the member; passed on the re-run) |

### Checks

| Check | Result |
|-------|--------|
| Sign-in with the email in capitals and spaces around it (API and app) | pass |
| A 73-character password on sign-in | pass (401 INVALID_CREDENTIALS, counted as one failure) |
| 10 wrong passwords from one IP, then the right one | pass (429 `LOGIN_LOCKED`, also with the email in capitals) |
| The app while locked, right password | pass ("Too many attempts. Wait a few minutes and try again.", no session) |
| `LOGIN_RATE_LIMITED` (30 attempts a minute for one account) | not tested (the per-IP route throttle, 10 a minute, answers first from one machine) |
| Refresh with a token rotated less than 30 s ago | pass (401 `TOKEN_SUPERSEDED`; the newer token still works) |
| Refresh with a token rotated more than 30 s ago | pass (401 TOKEN_INVALID; the newest token is revoked too) |
| Owner registers `QA+RcCase@Example.COM` | pass (stored lower-case; the same email in lower case is refused, 409 EMAIL_TAKEN) |
| Activation in the app, then Sign in with the email in mixed case and a trailing space | pass ("Account activated!"; code screen, then onboarding welcome) |
| Activation in the app with a common password | fail (BUG-0180) |
| Password length rule | fail (BUG-0182) |
| Staff invitation: email stored lower-case, preview, no password, reused link | pass (422 PASSWORD_REQUIRED; 409 STAFF_INVITE_USED) |
| Staff invitation: password rules on accepting | fail (BUG-0181) |
| Staff invitation for an existing account: not staff until accepted; preview needs no password | pass |
| Staff invitation accepted while signed in as another account | pass (403 SIGNED_IN_AS_DIFFERENT_USER) |
| Skipping consent ("Not now") → Home with "Set up your plan" | pass |
| Staff account lands in the staff app | pass (staff Dashboard) |
| BUG-0047: app on login, activate link → "Already activated? Sign in" → Change code | pass (code screen) |
| BUG-0013 (offline with an expired token) and BUG-0131 (delete timeout) | not tested (both need the API stopped or paused, which the other QA agent was using) |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0180 | medium | Set your password: a common password says "Your password must be 8 to 72 characters." |
| BUG-0181 | medium | Staff invitation acceptance: password rules (details on the board) |
| BUG-0182 | medium | Password length rule (details on the board) |

### Notes

- Flow 03's single failure: "Let's go" was tapped and the welcome screen stayed for 15 s. The run that follows the
  same steps with a pause before the tap, and the flow's re-run, both passed. The most likely cause is iOS's
  "Save Password?" sheet. It can appear after "Let's go" is already visible, once the flow has passed its
  "Not Now" check, and then it takes the tap. An ad-hoc run was seen stuck on that sheet over the welcome
  screen. Suggested flow fix: after "Let's go" appears, wait a moment and dismiss "Not Now" again before tapping.
- The app gives the same "Too many attempts. Wait a few minutes…" for `LOGIN_LOCKED` (about 15 minutes) and
  `LOGIN_RATE_LIMITED` (about a minute). That's accurate enough for both, so it isn't filed.
- The mobile app treats `TOKEN_SUPERSEDED` like any refused refresh and signs out. The API reference allows that
  when the client doesn't hold the newer token, and the app runs one refresh at a time, so this isn't filed.
- Lockout failures were spaced at 5 a minute so the shared per-IP sign-in throttle stayed open for the other
  simulator.
- The owner API removes staff and members softly; the leftover `qa+rc…` users, staff rows and invitations were
  deleted in the local DB.
