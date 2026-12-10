# Sign-in, account access and onboarding — test catalogue

Gym code entry, sign-in, forgot password, account activation, staying signed in and signing out, the onboarding
questionnaire and consent, units, and account deletion. Specs: `docs/00-product/core-flows.md` §4, §6 and §13,
`docs/00-product/member-features.md` Features 1 and 2, `docs/02-domains/identity.md`, `docs/02-domains/member.md`
and `docs/03-engineering/api-security.md`.

How each check is tested: **flow** means a Maestro flow in `apps/mobile/.maestro/auth-onboarding/`, **explore**
means exploratory testing by `qa-auth-onboarding`, and **phone** means a manual check on a real device.

Latest results are from `test/qa-new-areas@4710331` (first run on 2026-12-10, Run 1 in
`runs/2026-12-10-auth-onboarding.md`).

## Gym code

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-G01 | A code that doesn't exist stays on the screen with an error | flow 01 | pass ("Code not found") |
| AO-G02 | Lowercase code is accepted (the field upper-cases it) | flow 01 | pass |
| AO-G03 | Spaces around the code are trimmed; an empty field keeps Continue disabled | explore | pass |
| AO-G04 | A suspended gym's code is refused | explore | pass (API answers "Code not found" for ONEFITNESS) |
| AO-G05 | An organisation code (owner portal slug) in the member app | explore | fail (BUG-0049: accepted; the right password then shows "Wrong email or password") |

## Sign in

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-S01 | Gym code → sign in → Home | flow 01 | pass |
| AO-S02 | Wrong password and unknown email give the same plain message | explore | pass ("Wrong email or password. Please try again."; API 401 INVALID_CREDENTIALS for both) |
| AO-S03 | Empty email or password | explore | pass ("Please fill in all fields", checked in the app before any request) |
| AO-S04 | Email in capitals or with spaces signs in | explore | pass (app trims and lower-cases; the API also accepts capitals) |
| AO-S05 | A 200-character password is refused like any wrong password | explore | pass (API 401, no raw text) |
| AO-S06 | Staff account lands in the staff app | explore | pass (staff@devgym.com lands on the staff Dashboard) |
| AO-S07 | Trainer can switch to the member view | explore | pass (trainer@devgym.com: More → Switch to member view opens member onboarding) |
| AO-S08 | Sign in can't be submitted twice (button disabled while signing in) | explore | pass (code: disabled while loading; spinner seen) |
| AO-S09 | Suspended membership: plain message, no session | explore | pass ("Your account has been suspended. Contact your gym."; API 403 MEMBERSHIP_SUSPENDED, a wrong password still gets 401) |
| AO-S10 | Expired membership (§13): sign-in allowed, membership status visible, features blocked | explore | fail (BUG-0046: sign-in works, then a blank black screen) |
| AO-S11 | Unactivated account (no password yet) can't sign in | explore | pass (API 401 INVALID_CREDENTIALS) |

## Forgot password and activation

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-P01 | Forgot password answers the same for a known and an unknown email | explore | pass (API 204 for both; the app shows "If an account exists…") |
| AO-P02 | A reset completes: new password works, old one doesn't, other sessions end | explore | pass (API only, token planted in the local DB; the reset page is on the web app) |
| AO-P03 | A used reset token is refused | explore | pass (401 TOKEN_INVALID) |
| AO-P04 | Owner registers a member; the invite is emailed, never returned | explore | pass (no token in the response; `emailSent: false` locally) |
| AO-P05 | Activation in the app (deep link) with a valid password | explore | pass ("Account activated!") |
| AO-P06 | Activation: under 8 characters, mismatch, over 72 characters | explore | fail (BUG-0050: over 72 shows raw API text); mismatch pass |
| AO-P07 | A used or invalid activation token | explore | pass ("Token is invalid or has expired"; the screen has no way out, noted on BUG-0047) |
| AO-P08 | Sign in straight after activating | explore | fail (BUG-0047) |
| AO-P09 | Activate screens lay out cleanly | explore | fail (BUG-0052) |

## Session

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-T01 | Reopening the app stays signed in | flow 02 | pass |
| AO-T02 | Sign out returns to the gym code screen and stays signed out after reopening | flow 02 | pass |
| AO-T03 | Using the app after the 15-minute access token expires refreshes silently | explore | pass (17-minute idle, then Me and Home: the refresh token rotated, still signed in) |
| AO-T04 | Opening the app offline with an expired access token (BUG-0013) | explore | not tested (needs the API stopped, which other sessions use) |
| AO-T05 | A password reset elsewhere ends the app's session at its next refresh | explore | pass (API: the reset revoked every other refresh token) |

## Onboarding

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-O01 | A new member is sent to onboarding after signing in | flow 03 | pass |
| AO-O02 | Every step forward to Home, with a plan and daily target | flow 03 | pass |
| AO-O03 | Back keeps the answers | explore | pass (numbers step) |
| AO-O04 | Age 13–100, height 120–230 cm, weight 30–300 kg | explore | pass for age (12, 101) and height (119, 299 cm): limit message, Continue disabled; 30 / 180 / 84 accepted. Weight limits not checked cleanly (the typing went into Height, BUG-0048) |
| AO-O05 | Units switch keeps the numbers (kg ↔ lb, cm ↔ ft/in) | flow 03, explore | fail (BUG-0051: 84 kg becomes 84.01 and is saved) |
| AO-O06 | Goal weight must match the goal (below current to lose fat) | flow 03 | pass |
| AO-O07 | Skipping consent ("Not now") finishes onboarding without health data | explore | pass for an active member (Home with "Set up your plan"; no consent saved); blank screen for an expired one (BUG-0046) |
| AO-O08 | The keyboard doesn't cover the fields | explore | fail (BUG-0048) |
| AO-O09 | Home after onboarding shows the name, kcal left and weight card | flow 03 | pass |

## Delete account

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-D01 | Delete account asks for the password and confirmation | explore | pass (lists what's deleted and kept, password field, "Delete your account?" confirm) |
| AO-D02 | A wrong password gives a plain message | explore | pass ("That password isn’t right.") |
| AO-D03 | After deleting, the app is signed out and signing in again fails | explore | pass (back at the gym code screen; sign-in 401; DB: login anonymised, membership DELETED, profile gone, no live sessions) |

## Not testable on the simulator

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-X01 | Invite and reset emails arrive and their links open the right screen | phone | not tested (no email locally) |
| AO-X02 | iOS password autofill and Face ID | phone | not tested (simulator) |
