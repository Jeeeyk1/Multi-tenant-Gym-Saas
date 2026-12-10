# Auth and onboarding — test catalogue

The gym code screen, sign in and its error messages, forgot password, sign out, the activation link, the onboarding
questionnaire, and deleting an account. Specs: `docs/00-product/end-to-end-flows.md` (Flow 5, account activation),
`docs/00-product/member-features.md` (Feature 1, onboarding) and `docs/02-domains/identity.md`.

How each check is tested: **flow** means a Maestro flow in `apps/mobile/.maestro/auth-onboarding/`, **explore**
means exploratory testing by `qa-auth-onboarding`, and **phone** means a manual check on a real device.

Latest results are from `test/qa-auth-chat` (2026-12-10, `runs/2026-12-10-auth-onboarding.md`, Run 1).

## Gym code and sign in

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-S01 | An unknown gym code is refused and stays on Join your gym | flow 01 | pass |
| AO-S02 | A known code opens the gym's sign-in; Change code goes back | flow 01 | pass |
| AO-S03 | A wrong password shows "Wrong email or password. Please try again." and doesn't sign in | flow 02 | pass |
| AO-S04 | Empty fields show "Please fill in all fields" without calling the API | flow 02 | pass |
| AO-S05 | Repeated wrong passwords show the rate-limit message | explore | not tested (not run yet) |
| AO-S06 | A suspended member sees "Your account has been suspended. Contact your gym." | explore | not tested (not run yet) |
| AO-S07 | Sign in as the fixture member reaches Home | flow 04 | pass |

## Forgot password

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-F01 | A malformed email shows "Enter the email you sign in with." | flow 03 | pass |
| AO-F02 | An address with no account shows "Check your email" (same answer as a real account) | flow 03 | pass |
| AO-F03 | Use a different email and Back to sign in | flow 03 | pass |
| AO-F04 | The reset link from the email opens the web page and the new password works in the app | phone | not tested (needs a real email) |

## Sign out and activation

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-O01 | Sign out from Me returns to Join your gym; a relaunch stays signed out | flow 04 | pass |
| AO-A01 | The activation link opens Set your password | flow 05 | pass |
| AO-A02 | Activation form: under 8 characters and a mismatch are refused before the API | flow 05 | pass |
| AO-A03 | An unknown token is refused with an error, not "Account activated!" | flow 05 | pass |
| AO-A04 | A real invite token activates the account and the member can sign in | phone | not tested (needs an emailed token) |

## Onboarding

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-N01 | A new member signs in to the onboarding questionnaire and reaches the dashboard (Stay healthy, metric, no goal weight, maintenance plan) | flow 06 | pass |
| AO-N02 | Other goals, imperial units, values at the limits, Back between steps, Not now on consent | explore | not tested (not run yet) |
| AO-N03 | Quitting mid-way and relaunching | explore | not tested (not run yet) |

## Delete account

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-D01 | No password: "Enter your password to continue." | flow 07 | pass |
| AO-D02 | Wrong password, after confirming: "That password isn't right." | flow 07 | pass |
| AO-D03 | Cancel in the confirmation keeps the account | flow 07 | pass |
| AO-D04 | Deleting signs out to Join your gym with a toast | flow 07 | pass in 1 of 2 runs; once the API answered after 20 s and the app said "Could not delete your account" although it was deleted (run log, bug 1) |
| AO-D05 | The deleted login can't sign in again | flow 07 | pass |
