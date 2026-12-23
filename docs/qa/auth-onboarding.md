# Sign-in, account access and onboarding — test catalogue

Gym code entry, sign-in, forgot password, account activation, staying signed in and signing out, the onboarding
questionnaire and consent, units, and account deletion. Specs: `docs/00-product/core-flows.md` §4, §6 and §13,
`docs/00-product/member-features.md` Features 1 and 2, `docs/02-domains/identity.md`, `docs/02-domains/member.md`
and `docs/03-engineering/api-security.md`.

How each check is tested: **flow** means a Maestro flow in `apps/mobile/.maestro/auth-onboarding/`, **explore**
means exploratory testing by `qa-auth-onboarding`, and **phone** means a manual check on a real device.

Latest results are from `qa/rc-2026-12-23@f0eaf9e` (2026-12-23, `runs/2026-12-23-auth-onboarding.md`) for the flow
rows and every row marked 2026-12-23; the UX round section is from `ux/round-1@4185c1b` (Run 2 in
`runs/2026-12-11-auth-onboarding.md`); other rows keep their result from `qa/port-94@b0102bc` (2026-12-12),
`fix/qa-round-3@0f6a17d` (2026-12-11) or `test/qa-new-areas@4710331` (2026-12-10).

## Gym code

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-G01 | A code that doesn't exist stays on the screen with an error | flow 01 | pass ("We couldn't find that gym code. Check it with your gym and try again.") |
| AO-G02 | Lowercase code is accepted (the field upper-cases it) | flow 01 | pass |
| AO-G03 | Spaces around the code are trimmed; an empty field keeps Continue disabled | explore | pass |
| AO-G04 | A suspended gym's code is refused | explore | pass (API answers "Code not found" for ONEFITNESS) |
| AO-G05 | An organisation code (owner portal slug) in the member app | explore | pass (BUG-0049 fixed: "That's an organisation code…" on the code screen; API gym sign-in with it is 404 GYM_CODE_NOT_FOUND and doesn't count toward lockout) |

## Sign in

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-S01 | Gym code → sign in → Home | flow 01 | pass |
| AO-S02 | Wrong password and unknown email give the same plain message | flow 04, explore | pass ("Wrong email or password. Please try again."; API 401 INVALID_CREDENTIALS for both) |
| AO-S03 | Empty email or password | flow 04, explore | pass ("Please fill in all fields", checked in the app before any request) |
| AO-S04 | Email in capitals or with spaces signs in | explore | pass, 2026-12-23 (app and API; also straight after activating) |
| AO-S05 | A 73+ character password is refused like any wrong password | explore | pass, 2026-12-23 (API 401 INVALID_CREDENTIALS, counted as a failure) |
| AO-S06 | Staff account lands in the staff app | explore | pass, 2026-12-23 (staff@devgym.com lands on the staff Dashboard) |
| AO-S07 | Trainer can switch to the member view and back | explore | pass (BUG-0090 fixed: the onboarding welcome has "Back to staff view", which returns to the staff Dashboard; a relaunch stays in the staff app) |
| AO-S08 | Sign in can't be submitted twice (button disabled while signing in) | explore | pass (code: disabled while loading; spinner seen) |
| AO-S09 | Suspended membership: plain message, no session | explore | pass ("Your account has been suspended. Contact your gym."; API 403 MEMBERSHIP_SUSPENDED, a wrong password still gets 401) |
| AO-S10 | Expired membership (§13): sign-in allowed, membership status visible, features blocked | explore | pass (BUG-0046 fixed: an expired member with no plan gets Home with "Expired", Check in says the membership has ended; relaunch OK) |
| AO-S12 | A member with no plan (active, 7 days or less left) gets Home | explore | pass (Plan "—", days left shown; Membership screen "—" and "No renewals yet") |
| AO-S11 | Unactivated account (no password yet) can't sign in | explore | pass (API 401 INVALID_CREDENTIALS) |
| AO-S13 | 10 failures from one IP lock the account there: the right password gets 429 `LOGIN_LOCKED`; the app says "Too many attempts…" in plain words | explore | pass, 2026-12-23 |
| AO-S14 | More than 30 attempts a minute for one account: 429 `LOGIN_RATE_LIMITED` | explore | not tested (the per-IP throttle answers first from one machine) |

## Forgot password and activation

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-P01 | Forgot password answers the same for a known and an unknown email | flow 05, explore | pass (API 204 for both; the app shows "If an account exists…") |
| AO-P12 | Forgot password refuses a malformed email in the app; Use a different email and Back to sign in work | flow 05 | pass ("Enter the email you sign in with.") |
| AO-P02 | A reset completes: new password works, old one doesn't, other sessions end | explore | pass (API only, token planted in the local DB; the reset page is on the web app) |
| AO-P03 | A used reset token is refused | explore | pass (401 TOKEN_INVALID) |
| AO-P04 | Owner registers a member; the invite is emailed, never returned | explore | pass (no token in the response; `emailSent: false` locally) |
| AO-P05 | Activation in the app (deep link) with a valid password | explore | pass ("Account activated!") |
| AO-P06 | Activation: under 8 characters, mismatch, over 72 characters | flow 06 (under 8, mismatch), explore | pass (BUG-0050 fixed: "at least 8" / "at most 72 characters" checked in the app; mismatch pass on 2026-12-10) |
| AO-P07 | A used or invalid activation token | flow 06 (unknown token), explore | pass, 2026-12-23 ("This activation link has expired or was already used. Ask your gym to send a new one."; "Already activated? Sign in" is the way out) |
| AO-P08 | Sign in straight after activating | explore | pass, 2026-12-23 (no stored code: goes to the code screen, then signs in) |
| AO-P10 | "Already activated? Sign in", then Change code | explore | pass, 2026-12-23 (BUG-0047 fixed: with the app already on login when the link opens, Change code goes to the code screen) |
| AO-P11 | The login screen opened with no stored gym code goes to the code screen | explore | pass (by link) |
| AO-P09 | Activate screens lay out cleanly | explore | pass (BUG-0052 fixed) |
| AO-P13 | A common password at activation gets a message that says so | explore | fail, 2026-12-23 (BUG-0180: "Your password must be 8 to 72 characters.") |
| AO-P14 | The password length rule holds for any characters | explore | fail, 2026-12-23 (BUG-0182) |

## Session

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-T01 | Reopening the app stays signed in | flow 02 | pass |
| AO-T02 | Sign out returns to the gym code screen and stays signed out after reopening | flow 02 | pass |
| AO-T03 | Using the app after the 15-minute access token expires refreshes silently | explore | pass (17-minute idle, then Me and Home: the refresh token rotated, still signed in) |
| AO-T04 | Opening the app offline with an expired access token (BUG-0013) | explore | not tested (needs the API stopped, which other sessions use) |
| AO-T05 | A password reset elsewhere ends the app's session at its next refresh | explore | pass (API: the reset revoked every other refresh token) |
| AO-T06 | A refresh with a token rotated less than 30 s ago gets `TOKEN_SUPERSEDED` and revokes nothing | explore | pass, 2026-12-23 (API) |
| AO-T07 | A refresh with a token rotated more than 30 s ago revokes the newest one too | explore | pass, 2026-12-23 (API: TOKEN_INVALID for both) |

## Onboarding

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-O01 | A new member is sent to onboarding after signing in | flow 03 | pass |
| AO-O02 | Every step forward to Home, with a plan and daily target | flow 03 | pass |
| AO-O03 | Back keeps the answers | explore | pass (numbers step) |
| AO-O04 | Age 13–100, height 120–230 cm, weight 30–300 kg | explore | pass for age (12, 101, 3030) and height (119, 299, 180181 cm); weight 8484 kg shows "That weight looks off"; Continue disabled for each |
| AO-O05 | Units switch keeps the numbers (kg ↔ lb, cm ↔ ft/in) | flow 03, explore | pass (BUG-0051 fixed: 181 cm / 84 kg stay after lb · ft and back, and are saved as 181 / 84.00) |
| AO-O06 | Goal weight must match the goal (below current to lose fat) | flow 03 | pass |
| AO-O07 | Skipping consent ("Not now") finishes onboarding without health data | explore | pass, 2026-12-23 (active member: Home with "Set up your plan"); the expired case was not re-run |
| AO-O08 | The keyboard doesn't cover the fields | explore | pass (BUG-0048 fixed: the form scrolls above the number pad, Done bar and drag close it) |
| AO-O09 | Home after onboarding shows the name, kcal left and weight card | flow 03 | pass |

## Email case and staff invitations

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-L01 | A member registered with capitals in the email is stored lower-case | explore | pass, 2026-12-23 |
| AO-L02 | The same email in another case is refused | explore | pass, 2026-12-23 (409 EMAIL_TAKEN) |
| AO-I01 | A staff invitation stores the email lower-case and doesn't create staff until accepted | explore | pass, 2026-12-23 |
| AO-I02 | Preview shows the gym, email, role and whether a password is needed (new person: yes; existing account: no) | explore | pass, 2026-12-23 |
| AO-I03 | Accepting as a new person without a password | explore | pass, 2026-12-23 (422 PASSWORD_REQUIRED) |
| AO-I04 | Accepting as a new person: password rules | explore | fail, 2026-12-23 (BUG-0181) |
| AO-I05 | A used invitation link is refused | explore | pass, 2026-12-23 (409 STAFF_INVITE_USED) |
| AO-I06 | Accepting while signed in as a different account is refused | explore | pass, 2026-12-23 (403 SIGNED_IN_AS_DIFFERENT_USER) |
| AO-I07 | The web accept page (`/staff-invite/accept`) | explore | not tested (web; this area tests the API and the member app) |

## Delete account

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-D01 | Delete account asks for the password and confirmation | flow 07, explore | pass (lists what's deleted and kept, password field, "Delete your account?" confirm) |
| AO-D02 | A wrong password gives a plain message | flow 07, explore | pass ("That password isn’t right.") |
| AO-D03 | After deleting, the app is signed out and signing in again fails | flow 07, explore | pass (back at the gym code screen; sign-in "Wrong email or password"; DB on 2026-12-11: login anonymised, membership DELETED, profile gone, no live sessions) |
| AO-D04 | No password: "Enter your password to continue." without a confirmation | flow 07 | pass |
| AO-D05 | Cancel in "Delete your account?" keeps the account and the screen | flow 07 | pass |
| AO-D06 | The delete answers quickly for a member with a meal photo (photo clean-up after the answer) | flow 07, explore | pass (signed out with "Your account was deleted" within about 6 s) |
| AO-D07 | A delete that times out but went through still signs out ("Your member account was deleted") | explore | fail (BUG-0131: with the API paused past the 60 s timeout, "Could not delete your account…" although the account was deleted; a retry says "already deleted". 2 of 2) |

## Profile

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-M01 | Me tab header (avatar, name, status) reads cleanly | explore | fail (BUG-0096: the avatar initials are clipped at the top) |

## UX round (2026-12-11)

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-U01 | "Join your gym" heading, gym logo tile on sign-in, "Change code" with a chevron icon and a clean label | explore | pass |
| AO-U02 | Solid primary buttons on the code, sign-in, forgot password and activation screens | explore | pass |
| AO-U03 | Auth screens readable in light mode (accent links, status bar) | explore | fail (BUG-0108) |
| AO-U04 | Auth and onboarding screens at XXL text (after a relaunch) | explore | pass |
| AO-U05 | Me regrouped: profile and membership, Fitness profile, Preferences, Account; QR and AI coach rows gone; logo tile; footer links | explore | pass |
| AO-U06 | Me: Dark mode switch on in dark mode, aligned, visible when off in light mode | explore | fail (BUG-0109) |

## Not testable on the simulator

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-X01 | Invite and reset emails arrive and their links open the right screen | phone | not tested (no email locally) |
| AO-X02 | iOS password autofill and Face ID | phone | not tested (simulator) |
