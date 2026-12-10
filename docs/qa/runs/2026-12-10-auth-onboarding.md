# Auth and onboarding test runs — 2026-12-10

## Run 1: writing and stabilising the flows

- **Build:** `test/qa-auth-chat` (on `develop@4710331`), iOS debug build
- **Device:** "FitOps QA 3" simulator (iPhone 17 Pro, iOS 26.4), its own API (port 9031) and Metro (port 9035)
- **Database:** throwaway `gym_saas_features_qa`, migrated and seeded with the repo scripts, dropped afterwards
- **Accounts:** dev fixture member (01–05); a new member from `db/qa/throwaway-member.ts` for each 06–07 run
- **Who:** Features session, while writing the flows (no exploratory pass)

### Setup issues (not app bugs)
- On the fresh database the fixture member hadn't done onboarding; flow 06 was run once with it to finish it.
- Flow fixes: fields whose accessibility label repeats the label above them (`index: 1`), the Me tab tapped by
  position, rows near the dock centred before tapping, the delete-account alert tapped by position (its buttons
  repeat text behind it and don't always show in the view hierarchy), "Let's go" and "Change code" retries, and the
  new-badge popup's "Nice" button.

### Results

| Check | Result |
|-------|--------|
| Flow 01: unknown gym code refused; DEVGYM opens sign-in; Change code goes back | pass |
| Flow 02: wrong password message; empty fields message | pass |
| Flow 03: malformed email refused; address with no account gets "Check your email"; Use a different email; Back | pass |
| Flow 04: sign in, sign out from Me, relaunch stays signed out | pass |
| Flow 05: activation link opens Set your password; short and mismatched passwords refused; unknown token refused | pass |
| Flow 06: new member through onboarding (Stay healthy, metric, Skip goal weight, maintenance plan) to the dashboard | pass |
| Flow 07: no password, wrong password, Cancel, delete, the login no longer signs in | pass in the final run; once failed on bug 1 |
| Real activation and the reset link from an email | not tested (needs a real email; phone check) |

Final full run: 7 of 7 flows passed.

### Bugs found (for the bug board)

1. **Delete account can report a failure after deleting the account** (medium, seen in 1 of 2 deletions). Steps:
   sign in as a throwaway member, Me → Delete account, enter the password, Delete account → Delete account.
   Expected: signed out with "Your account was deleted". Actual: after 20 s the screen says "Could not delete your
   account. Check your connection and try again."; the API log shows the account deleted and sessions ended, then
   the photo clean-up (`deleteMemberUploads`, listing storage) took 20.4 s, and the app's request timeout is 20 s.
   `DeleteMyAccountUseCase` awaits the best-effort clean-up before it answers. Trying again then says the account
   was already deleted. The other deletion answered in 1.8 s.

### Notes
- Observation outside this area, not checked further: on the fresh database the staff dashboard showed "Total
  members 0" although DEVGYM has 25+ active members.
- Not tested: exploratory checks in `docs/qa/auth-onboarding.md` marked "not tested" (for the QA agent).
