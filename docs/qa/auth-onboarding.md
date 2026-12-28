# Sign-in, account access and onboarding — test catalogue

Gym code entry, sign-in, forgot password, account activation, staying signed in and signing out, the onboarding
questionnaire and consent, units, and account deletion. Specs: `docs/00-product/core-flows.md` §4, §6 and §13,
`docs/00-product/member-features.md` Features 1 and 2, `docs/02-domains/identity.md`, `docs/02-domains/member.md`
and `docs/03-engineering/api-security.md`.

How each check is tested: **flow** means a Maestro flow in `apps/mobile/.maestro/auth-onboarding/`, **explore**
means exploratory testing by `qa-auth-onboarding`, and **phone** means a manual check on a real device.

Rows marked "2026-12-24" are from `fix/mobile-rc-round@ae5524aa` (2026-12-24, final AX5 sweep pass on simulator B in `runs/2026-12-24-mobile-ax5-sweep-b.md`, not merged). Rows marked "88c03d0e" are from `fix/mobile-rc-round@88c03d0e` (2026-12-24, re-check of the last mobile fixes on simulator B in `runs/2026-12-24-mobile-recheck-b.md`, not merged). Rows marked "bef74f44" are from `fix/mobile-rc-round@bef74f44` (2026-12-24, second re-check of the last mobile fixes on simulator B in `runs/2026-12-24-mobile-recheck-b2.md`, not merged). Rows marked "663cd1b5" are from `fix/mobile-rc-round@663cd1b5` (2026-12-28, final mobile check B on simulator 001BA59B in `runs/2026-12-28-mobile-final-b.md`, not merged). Rows marked "73fda938" are from `fix/app-session-end@73fda938` (2026-12-28, the session-end re-test on simulator 001BA59B in `runs/2026-12-28-session-end.md`, not merged; flows 01–07 all passed there).

Rows marked "2026-12-23" are from `fix/mobile-rc-round@f79abed6` (2026-12-23, mobile fixes re-test in `runs/2026-12-23-mobile-fixes-nutrition-me.md`, not merged). Otherwise, latest results are from `qa/port-94@b0102bc` (2026-12-12, `runs/2026-12-12-port-94-retest.md`) for the flow rows and
the delete-account rows re-tested there, including flows 04–07 ported from PR #94; the UX round section is from `ux/round-1@4185c1b` (Run 2 in
`runs/2026-12-11-auth-onboarding.md`); other rows keep their result from `fix/qa-round-3@0f6a17d` (Run 1) or
`test/qa-new-areas@4710331` (2026-12-10).

## Gym code

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-G01 | A code that doesn't exist stays on the screen with an error | flow 01 | pass (73fda938, 2026-12-28) |
| AO-G02 | Lowercase code is accepted (the field upper-cases it) | flow 01 | pass (73fda938, 2026-12-28) |
| AO-G03 | Spaces around the code are trimmed; an empty field keeps Continue disabled | explore | pass |
| AO-G04 | A suspended gym's code is refused | explore | pass (API answers "Code not found" for ONEFITNESS) |
| AO-G05 | An organisation code (owner portal slug) in the member app | explore | pass (BUG-0049 fixed: "That's an organisation code…" on the code screen; API gym sign-in with it is 404 GYM_CODE_NOT_FOUND and doesn't count toward lockout) |

## Sign in

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-S01 | Gym code → sign in → Home | flow 01 | pass (73fda938, 2026-12-28) |
| AO-S02 | Wrong password and unknown email give the same plain message | flow 04, explore | pass (73fda938, 2026-12-28) |
| AO-S03 | Empty email or password | flow 04, explore | pass (73fda938, 2026-12-28) |
| AO-S04 | Email in capitals or with spaces signs in | explore | pass (app trims and lower-cases; the API also accepts capitals) |
| AO-S05 | A 200-character password is refused like any wrong password | explore | pass (API 401, no raw text) |
| AO-S06 | Staff account lands in the staff app | explore | pass (staff@devgym.com lands on the staff Dashboard) |
| AO-S07 | Trainer can switch to the member view and back | explore | pass (BUG-0090 fixed: the onboarding welcome has "Back to staff view", which returns to the staff Dashboard; a relaunch stays in the staff app) |
| AO-S08 | Sign in can't be submitted twice (button disabled while signing in) | explore | pass (code: disabled while loading; spinner seen) |
| AO-S09 | Suspended membership: plain message, no session | explore | pass ("Your account has been suspended. Contact your gym."; API 403 MEMBERSHIP_SUSPENDED, a wrong password still gets 401) |
| AO-S10 | Expired membership (§13): sign-in allowed, membership status visible, features blocked | explore | pass (BUG-0046 fixed: an expired member with no plan gets Home with "Expired", Check in says the membership has ended; relaunch OK) |
| AO-S12 | A member with no plan (active, 7 days or less left) gets Home | explore | pass (Plan "—", days left shown; Membership screen "—" and "No renewals yet") |
| AO-S11 | Unactivated account (no password yet) can't sign in | explore | pass (API 401 INVALID_CREDENTIALS) |
| AO-S13 | Sign out, gym code and sign in at AX5 (after a relaunch): words whole, Continue and Sign in reachable, lands on Home | explore | pass (ae5524aa, 2026-12-24) |
| AO-S14 | The Email keyboard's "next" key moves to Password | explore | pass (BUG-0214 fixed; 88c03d0e, 2026-12-24: default size 3 runs, AX5 4 runs; Password focused and typed into) |
| AO-S15 | Sign in at AX5: with Email focused, Password and Show are above the keyboard; after "next" Password stays on screen | explore | pass (88c03d0e, 2026-12-24, twice; after typing into Password the form scrolls past it, simulator only, see the run log) |
| AO-S16 | Flow 01 (sign in) at AX5 | flow 01 (at AX5) | pass (663cd1b5, 2026-12-28, twice; the flow now uses the keyboard's keys) |

## Forgot password and activation

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-P01 | Forgot password answers the same for a known and an unknown email | flow 05, explore | pass (73fda938, 2026-12-28) |
| AO-P12 | Forgot password refuses a malformed email in the app; Use a different email and Back to sign in work | flow 05 | pass (73fda938, 2026-12-28) |
| AO-P02 | A reset completes: new password works, old one doesn't, other sessions end | explore | pass (API only, token planted in the local DB; the reset page is on the web app) |
| AO-P03 | A used reset token is refused | explore | pass (401 TOKEN_INVALID) |
| AO-P04 | Owner registers a member; the invite is emailed, never returned | explore | pass (no token in the response; `emailSent: false` locally) |
| AO-P05 | Activation in the app (deep link) with a valid password | explore | pass ("Account activated!"; f79abed6, 2026-12-23, twice with a planted member invite link) |
| AO-P06 | Activation: under 8 characters, mismatch, over 72 characters | flow 06 (under 8, mismatch), explore | pass (73fda938, 2026-12-28) |
| AO-P07 | A used or invalid activation token | flow 06 (unknown token), explore | pass (73fda938, 2026-12-28) |
| AO-P08 | Sign in straight after activating | explore | pass (no stored code: goes to the code screen, then signs in) |
| AO-P10 | "Already activated? Sign in", then Change code | explore | fail (BUG-0047 still open: with the app already on login when the link opens, Change code does nothing) |
| AO-P11 | The login screen opened with no stored gym code goes to the code screen | explore | pass (by link) |
| AO-P13 | Activation with a common password ("password1") says "That password is too common…", not a length message | explore | pass (BUG-0180 fixed; f79abed6, 2026-12-23) |
| AO-P14 | Activation with 37 "é" (74 bytes, over the 72-byte limit) is refused on the screen before sending | explore | pass (f79abed6, 2026-12-23: "Password is too long…", account not activated) |
| AO-P15 | Activation: "next" on New password moves to Confirm password (default size and AX5) | explore | pass (88c03d0e, 2026-12-24, twice at each size, with an unknown token) |
| AO-P09 | Activate screens lay out cleanly | explore | pass (BUG-0052 fixed) |

## Session

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-T01 | Reopening the app stays signed in | flow 02 | pass (73fda938, 2026-12-28) |
| AO-T02 | Sign out returns to the gym code screen and stays signed out after reopening | flow 02 | pass (73fda938, 2026-12-28) |
| AO-T03 | Using the app after the 15-minute access token expires refreshes silently | explore | pass (17-minute idle, then Me and Home: the refresh token rotated, still signed in) |
| AO-T04 | Opening the app offline with an expired access token (BUG-0013) | explore | not tested (needs the API stopped, which other sessions use) |
| AO-T05 | A password reset elsewhere ends the app's session at its next refresh | explore | pass (API: the reset revoked every other refresh token) |
| AO-T06 | Suspended by staff while on Home: the next pull to refresh goes to "Join your gym" with "Your session has ended. Sign in again.", no stale Home | explore | pass (BUG-0240 fixed; 73fda938, 2 of 2 with throwaway members) |
| AO-T07 | Suspended while on Home, then the Chat tab: the same notice, no "Couldn't load chat" | explore | pass (BUG-0240 fixed; 73fda938, 2 of 2) |
| AO-T08 | Removed by the owner, then a pull to refresh on Home: the same notice | explore | pass (BUG-0240 fixed; 73fda938, 2 of 2; Me has no pull to refresh, so the member was sent back to Home first) |
| AO-T09 | A Chat channel open when the member is suspended or removed: the socket ends and the app signs out on its own, no "Reconnecting" toast | explore | pass (BUG-0240 fixed; 73fda938, suspended 2 of 2, removed 2 of 2) |
| AO-T10 | After a session ended: signing in again (reactivated) shows Home without the notice; another account (the fixture member) sees only its own data; a normal Sign out shows no notice | explore | pass (73fda938: same member 4 of 4, fixture member 2 of 2, Sign out 2 of 2) |
| AO-T11 | Sign out on Me with the network off or the API unreachable still reaches sign-in | explore | not tested (the simulator shares the host's network and the API is shared, so neither can be cut for this simulator alone) |
| AO-T12 | A brief network failure during an active session keeps the app signed in | explore | not tested (same reason as AO-T11) |

## Onboarding

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-O01 | A new member is sent to onboarding after signing in | flow 03 | pass (73fda938, 2026-12-28) |
| AO-O02 | Every step forward to Home, with a plan and daily target | flow 03 | pass (73fda938, 2026-12-28) |
| AO-O03 | Back keeps the answers | explore | pass (numbers step) |
| AO-O04 | Age 13–100, height 120–230 cm, weight 30–300 kg | explore | pass for age (12, 101, 3030) and height (119, 299, 180181 cm); weight 8484 kg shows "That weight looks off"; Continue disabled for each |
| AO-O05 | Units switch keeps the numbers (kg ↔ lb, cm ↔ ft/in) | flow 03, explore | pass (73fda938, 2026-12-28) |
| AO-O06 | Goal weight must match the goal (below current to lose fat) | flow 03 | pass (73fda938, 2026-12-28) |
| AO-O07 | Skipping consent ("Not now") finishes onboarding without health data | explore | pass for an active member (2026-12-10); the expired case was not re-run (BUG-0046's Home crash is fixed) |
| AO-O08 | The keyboard doesn't cover the fields | explore | pass (BUG-0048 fixed: the form scrolls above the number pad, Done bar and drag close it) |
| AO-O09 | Home after onboarding shows the name, kcal left and weight card | flow 03 | pass (73fda938, 2026-12-28) |
| AO-O10 | Onboarding pace step at AX5: pace names whole, Goal date / Per week / Daily readable | explore | pass (BUG-0211 fixed, bef74f44, 2026-12-24, twice with throwaway members: "Balanced" whole, Recommended under it, stats readable) |

## Delete account

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-D01 | Delete account asks for the password and confirmation | flow 07, explore | pass (73fda938, 2026-12-28) |
| AO-D02 | A wrong password gives a plain message | flow 07, explore | pass (73fda938, 2026-12-28) |
| AO-D03 | After deleting, the app is signed out and signing in again fails | flow 07, explore | pass (73fda938, 2026-12-28) |
| AO-D04 | No password: "Enter your password to continue." without a confirmation | flow 07 | pass (73fda938, 2026-12-28) |
| AO-D05 | Cancel in "Delete your account?" keeps the account and the screen | flow 07 | pass (73fda938, 2026-12-28) |
| AO-D06 | The delete answers quickly for a member with a meal photo (photo clean-up after the answer) | flow 07, explore | pass (73fda938, 2026-12-28) |
| AO-D07 | A delete that times out but went through still signs out ("Your member account was deleted") | explore | fail (BUG-0131: with the API paused past the 60 s timeout, "Could not delete your account…" although the account was deleted; a retry says "already deleted". 2 of 2) |

## Profile

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| AO-M01 | Me tab header (avatar, name, status) reads cleanly | explore | fail (BUG-0096: the avatar initials are clipped at the top) |
| AO-M02 | Me at AX5: Badges card one per row; Membership and Fitness profile values under their labels, words whole; Edit whole; default size unchanged | explore | pass (BUG-0196 fixed; f79abed6, 2026-12-23) |
| AO-M03 | Me header at AX5: name and equipped-badge icons on screen | explore | pass (BUG-0201 fixed; ae5524aa, 2026-12-24, twice) |
| AO-M04 | Edit profile at AX5: Cancel, title and Save on screen; metric fields fit | explore | pass (BUG-0202 fixed; ae5524aa, 2026-12-24, twice: Cancel and Save on top, title under them, "76 kg" under Target weight) |
| AO-M07 | Edit profile at AX5: change a value and Save | explore | pass (ae5524aa, 2026-12-24: Target weight 76 → 77 → 76, each shown on Me and in the API) |
| AO-M08 | Edit profile ranges: Weight 9084 shows the range under the field (kg: 30–300; lb: 66.2–661.3); Save shows the banner and doesn't save | explore | pass (ae5524aa, 2026-12-24, default size; lb with units set to imperial through the API, then restored) |
| AO-M05 | Membership screen at AX5: words whole, values on screen | explore | pass (BUG-0203 fixed; ae5524aa, 2026-12-24, twice) |
| AO-M06 | Me at the default size after the AX5 sweep: Me and Edit profile look as before | explore | pass (bef74f44, 2026-12-24) |
| AO-M10 | Me Membership card title at AX5: whole and full size (no auto-fit) | explore | pass (bef74f44, 2026-12-24, twice) |
| AO-M09 | Blocked people and Delete account (opened only) at AX5 | explore | pass (ae5524aa, 2026-12-24) |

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
