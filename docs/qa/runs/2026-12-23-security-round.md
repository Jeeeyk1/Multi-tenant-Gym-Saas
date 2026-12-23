# Security round: web portal and admin console run — 2026-12-23

## Run 1: regression and tampering checks for the security round

- **Build:** `sec/hardening-round@fb9e201`. Servers for this branch only: API on 9031, portal on 9032, admin console on
  9033 (Next dev servers), the shared local database. Nothing was restarted or built; the e2e suite was not run (it
  passed 13/13 on this branch before the run).
- **Browser and widths:** Chromium (Playwright 1.65), 1440 x 900 and 390 x 844.
- **Who:** `qa-web-portal` agent.
- **Roles:** owner (`manager@devgym.com`) and staff (`staff@devgym.com`), each at 1440 and 390 px. Where a flow is
  owner-only (plans, staff, billing, settings, member removal) staff were checked for no access in the UI and by
  replaying the owner's action. Trainer not in scope.
- **Tampering method:** each server action POST was recorded in the browser (`Next-Action` header and body) and
  replayed from the same page with `fetch`, with the ids replaced by another gym's (One Fitness Horizon) ids, random
  UUIDs, non-UUIDs (`not-a-uuid`, `../../members`, `1 OR 1=1`), an extra leading gym id argument, or replayed as staff.
  The database was checked afterwards.
- **Test data:** members `qa+sec-*@example.com` (three registered, one bulk-invited, two `...example` addresses from
  BUG-0184), plans "QA Sec Plan A/B", eight "QA Sec" announcements, channels "QA Sec Room 2", "QA Sec Staff Room",
  "QA Sec Staff Wide 2" with QA messages, seeded QA reports and join requests (reporters and requesters were QA
  members), two QA staff seeded with a pending activation, two staff invitations, custom badges "QA Sec Badge A/B",
  Bench press and Back squat on the leaderboard with their ladders, three seeded PR submissions, invoice
  `QA-SEC-0001` (₱1.00), the QA gym `QASEC1` and its owner, and the QA admin. Members were removed through Remove
  member in the portal; the rest was deleted from the local database. The leaderboard (no lifts), the role setting
  (default, no override rows), the fixture invoice (`INV-202612-D3D7C719`, Open) and the gym count (4) are as they
  were. `admin-qa.ts delete` was run at the end.
- **AI:** 2 assistant requests (one owner, one staff).

### 1. Server actions (normal use)

| Area | Check | Result |
|------|-------|--------|
| Dashboard | Trend 7 → 30 → 7 days (7, 30, 7 rows), owner 1440 and 390; staff have no chart (`reports.view`, by design) | pass |
| Dashboard | Check in dialog: search finds the QA member, check in, "In the gym now" shows them; check out from the row (⋮ at 1440, Check out button at 390) | pass (owner and staff, both widths) |
| Dashboard | Check in from a member page: "is checked in.", button shows In the gym | pass (owner 1440, staff 390) |
| Members | Register with a plan, Renew (renewal listed), Suspend, Reactivate | pass (owner 1440 and 390, staff 390) |
| Members | Remove member (owner, six QA members, opens Members); staff ⋮ has only Suspend | pass |
| Plans | Create, edit (name, ₱475.50), deactivate after confirming, activate | pass (owner 1440 and 390); staff have no New plan (1440, 390) |
| Announcements | Create, edit the title, archive after confirming; listed under Archived | pass (owner and staff, both widths) |
| Chat | Create a channel needing approval, edit name and description | pass (owner 1440, staff 1440); staff created one at 390 |
| Chat | A duplicate channel name is refused | pass ("A channel with this name already exists (Ref: …)") |
| Chat | Archive after confirming, then Restore from Archived | pass (owner 1440, staff 390) |
| Chat | Send and delete a message: over the socket (owner 1440) and through the `deleteMessage` server action with the socket blocked (staff 390) | pass |
| Chat | Reported messages: dismiss (message stays) and remove (deleted), seeded QA reports | pass (owner 1440, staff 390 and 1440) |
| Chat | Join requests: approve (member added to the channel) and decline | pass (owner 1440 and 390, staff 390 and 1440) |
| Billing | Subscription panel loads (owner 1440 and 390); staff go to the dashboard | pass |
| Billing | Submit a payment reference on the QA invoice: "submitted — awaiting admin verification", DB AWAITING_VERIFICATION | pass (owner 1440) |
| Staff | Invite (pending row), Resend invite on the invitation, Cancel invite after confirming | pass (owner 1440 and 390) |
| Staff | Pending-activation staff: Resend invite, Edit roles add Trainer, remove Trainer after confirming, Deactivate | pass (owner 1440 and 390) |
| Badges | Create a custom badge (listed); staff have no New badge | pass (owner 1440 and 390; staff 390) |
| Badges | Ladder switch off after confirming, then Switch on (state survives reload) | pass (owner 1440 Bench press, staff 390 Back squat; staff have `leaderboard.manage`) |
| Badges | Award a custom badge from the member page | pass (owner 1440, staff 390) |
| Leaderboard | Config: switch a lift on and save; off and save at the end | pass (owner 1440, staff 390) |
| Leaderboard | Pending: approve and reject (with a reason), seeded QA submissions | pass (owner 1440, staff 390 and 1440) |
| Insights | Owner asks "Suspend the member QA Sec o2.": action card, Suspend → "Suspended QA Sec o2.", DB SUSPENDED; meter 40 → 39 | pass |
| Insights | Staff (390) asks to reactivate: action card, Cancel → "Cancelled. Nothing was changed."; meter 15 → 14 | pass |
| Settings | "Staff can manage the leaderboard" off (confirm) and on again, after reload each time; no override row left | pass (owner 1440 and 390); staff go to the dashboard |
| Settings | Bulk invite (Members page) with a 3-row CSV: 1 Ready, 1 Exists, 1 Invalid; Send → "1 member added." | pass (owner 1440) |
| Layout | No sideways scroll on every page above at 390 px | pass |

### 1b. Session ended and tampered ids

| Check | Result |
|-------|--------|
| WA-W115 Sign out in a fourth tab, then act in the other tabs (owner 1440 twice, staff 390): plan deactivate, member suspend, announcement create, check-in search, trend switch | fail (BUG-0183). Each action POST gets 307 to `/` from the middleware: "Could not update plan. Check your connection and try again.", "Something went wrong. Please try again.", "Could not load members.", and the chart switch replaces the dashboard with "This page couldn't load". Nothing changed in the DB |
| Check-ins: `checkInMember` with another gym's member, a non-UUID, `../../members`, a gym id first; `checkOutMember` with another gym's check-in and `x/../../y`; `getCheckinsTrend` 365 and `"7"` | pass (refused; another gym's member still has 3 check-ins; trend "Choose 7 or 30 days.") |
| Plans: toggle another gym's plan, `nope`, gym id first; staff replaying the owner's toggle | pass ("Membership plan not found", "Plan not found.", "Invalid value.", staff "Missing permission: gym.settings"; nothing changed) |
| Chat: update, archive and restore another gym's channel and non-UUIDs; delete another gym's message (both id orders) and `x`; dismiss and remove another gym's message; approve/decline a decided, unknown or `../../` request; create with another gym's id first | pass (all refused; One Fitness Horizon General unchanged; no QA channel in another gym) |
| Staff: deactivate and assign a role on another gym's staff, `abc`, role `x`; staff replaying assign OWNER to themselves and deactivate; cancel an unknown invitation | pass (refused; staff@devgym.com still only Staff; foreign staff still active) |
| Badges: award to another gym's member, with an extra `gymId`, bad badge id; ladder with non-UUID and unknown exercise; staff creating a badge; badge with extra `gymId` | pass (refused). `awardBadge` called with only the member id answers 500 (TypeError reading `customBadgeId`); nothing changed |
| Leaderboard: approve a decided, unknown and `1;drop` submission; config with `../../x`, a non-array, `[null]`, an unknown exercise | pass (refused; config unchanged) |
| Billing: payment on another gym's invoice and `../../../members` (bound argument edited in the multipart body); staff replaying the owner's payment | pass ("Invoice not found", staff "Missing permission: billing.manage"; foreign invoice still Open) |
| Role setting: key with a newline, unknown key, `"false"` as a string, `../../x`; staff replaying it | pass ("Setting not found.", "Unknown role setting", "Invalid value.", staff refused) |
| Assistant: confirm a used and a cancelled action (owner and staff), `x/../../members`; usage with another gym's id | pass (refused; usage shows the session's own gym) |

### 2. Admin sessions (console 9033, API 9031)

| Check | Result |
|-------|--------|
| WA-A52 Sign in with the QA admin (password + TOTP); cookie `admin_token` httpOnly, SameSite Strict | pass |
| WA-A52 `UPDATE system_admins SET is_active=false`: the next API request answers 401 (141 ms after the update); the open console's next action goes to `/login?session=ended` "Your session has ended. Sign in again to continue." | pass |
| WA-A52 Reactivate (`session_version` 1 → 2): the old token still 401, the old cookie goes to sign-in and is cleared | pass |
| WA-A52 Sign-in while inactive: "Invalid email or password", no code step | pass |
| WA-A53 Sign in again, then `admin-qa.ts create` (new password and secret, `session_version` 5): old token 401, every dashboard URL goes to sign-in | pass |
| WA-A53 Sign-in with the new password and TOTP works; admin API 200 | pass |
| `admin-qa.ts delete` at the end (row and `.admin-qa.env` gone) | done |

### 3. API hardening

| Check | Result |
|-------|--------|
| WA-W116 Bulk-invite validate: 8 odd emails (10,001, 3,000 `@`, 4,002 `a@....`, 20,012 characters, a space, two `@`, a 6,006-character domain) answered in 30 ms; 1,500 rows of 2,400-character emails (3.6 MB) in 261 ms | pass (fast) |
| WA-W116 A sheet with 63 header columns, and one with a 63-cell row under a 3-column header: 400 `SPREADSHEET_TOO_WIDE` "The sheet has more than 50 columns", shown as is in the portal (owner 1440 and 390, staff 390) | pass |
| WA-W116 Emails over 255 characters and `name@...example` are marked Ready; on Send the long one is skipped ("1 row skipped", no reason) and `qa+sec-dots@...example` is created as a member; repeated through the API with `qa+sec-dots2@..example` | fail (BUG-0184; not a regression, the check keeps the old rule) |
| WA-A54 Gym created through Invite gym client (Starter, pay-first): code `QASEC1` saved as typed (6 characters, matches the DTO's `^[A-Z0-9]{3,12}$`) | pass |
| `gym-code.generator.ts` (used by `CreateGymUseCase`, not the admin invite): 20,000 samples are all 12 characters, A–Z/2–9 suffix without 0, O, 1, I, L, 31 suffix characters evenly drawn; its unit tests 13/13 | pass, but see note: codes are 12 characters, not 6–8 |

### 4. Org roles

| Check | Result |
|-------|--------|
| Org owner opens billing and gym settings | not tested: the only org owner logins in the local data are personal accounts with no known password; `docs/qa/` and `e2e-testing.md` name none. DEVGYM's organization has no `organization_members` |
| CO_OWNER and ORG_ADMIN have no billing access | not tested: no such accounts locally (covered by `gym-settings-org.int-spec.ts` and the billing permission tests) |

### Bugs filed

| Id | Severity | Title |
|----|----------|-------|
| BUG-0183 | medium | Web portal: after signing out in another tab, actions show "check your connection" (or the page error) instead of "Your session has ended. Sign in again." |
| BUG-0184 | medium | Bulk invite: emails over 255 characters are marked Ready, then skipped with no reason; `name@...example` is created as a member |

### Notes

- **Gym code length.** The brief expected 6–8 characters. `CODE_LENGTH` in `gym-code.generator.ts` has been 12 since
  it was added; this branch only changed how the suffix is drawn. Admin-invited gyms use the code the admin types
  (3–12). No doc gives 6–8, so nothing was filed.
- **`awardBadge` 500.** Replaying it with the second argument missing throws a TypeError before `actionGym` runs
  (`data.customBadgeId`). Only reachable by a crafted request and nothing changes, so not filed.
- **Raw API text.** Some refusals reached only by tampering show the API message with its Ref (for example
  "Missing permission: gym.settings (Ref: …)"); the normal UI never shows them. The duplicate channel name message also
  carries a Ref, as before.
- **Local email.** Invite and resend toasts say the email could not be sent (no mail service locally), as in earlier
  runs.
- **Dev overlay.** At 390 px the Next.js dev indicator covers the ⋮ of the last staff row; the menu was opened with
  the keyboard. Dev builds only.
- **Script sessions.** Early on, scripts that crashed didn't save rotated cookies, and the stale refresh token later
  signed the test account out (expected reuse protection, WA-W70). The scripts now save cookies after every rotation.
- No password, token, TOTP secret or code was printed, logged, screenshotted or written to a file in the repo.
  Browser state with session cookies stayed in the session scratchpad and was deleted for the admin.

## Run 2: follow-up on the security round fixes

- **Build:** `sec/hardening-round@a11c781`, same servers as Run 1 (API 9031, portal 9032, admin console 9033, Next
  dev servers) and the shared local database. Nothing was restarted or built by the run; the e2e suite was not run.
  The machine restarted part-way through. Docker and the three servers were brought back on the same commit, and
  the run continued with fresh sign-ins.
- **Browser and widths:** Chromium (Playwright 1.65), 1440 x 900 and 390 x 844.
- **Who:** `qa-web-portal` agent.
- **Test data:** members `qa+sec-r2a`, `qa+sec-r2s`, `qa+sec-r2valid`, `qa+sec-apia`, `qa+sec-apib` (`@example.com`),
  plan "QA R2 Plan", channel "QA R2 Room 2" with two QA messages, staff invitations `qa+sec-inv-r2w` and
  `qa+sec-inv-r2a` (accepted as new people). The invitation, activation and reset links were given known throwaway
  tokens by setting their hashes in the database, and reset links were added the same way. Members were removed
  through Remove member in the portal. The QA staff, invitations, plan and channel were deleted from the local
  database, and `admin-qa.ts delete` was run at the end. No QA rows are left.

### 1. Session ended in another tab (BUG-0183)

| Check | Result |
|-------|--------|
| Plan edit Save after signing out in another tab (owner 1440, 3 runs) | pass: toast "Your session has ended. Sign in again.", then the tab goes to sign-in (~200 ms) with the toast still showing; price unchanged in the DB |
| Check in from the dialog and from the member page (owner 1440 ×2, staff 390) | pass: the same toast, then sign-in; no check-in row added |
| Dashboard chart 7 → 30 days (owner 1440, 3 runs) | fail (BUG-0183): straight to the sign-in page with no message; the message above the chart never shows |
| Chat send | pass: the open chat tab goes to sign-in on its own within ~1.5 s (socket closed, no session on reconnect), 3 of 3. In the first attempt, before that, a message sent right after the sign-out was saved through the still-open socket. It didn't happen again in 3 tries, so it wasn't filed |
| Session cookies cleared after the action; loading a page afterwards goes to sign-in | pass |
| Signed-in flow unaffected: chart 7/30/7 (7, 30, 7 rows), plan create, edit, deactivate, activate, check in and out | pass (owner 1440, staff 390) |

### 2. Bulk invite emails (BUG-0184)

| Check | Result |
|-------|--------|
| Preview: 309- and 269-character emails, `qa+sec-dots@...example`, `..example` | pass: Invalid ("Missing or invalid email" in the badge tooltip and the validate API); owner 1440 and 390, two sheets |
| Import: Send imports only the valid row ("1 member added.") | pass |
| `POST /members/bulk-invite` with the bad rows, twice | pass: created 1, three rows skipped with reason "Invalid email"; no member made for a bad address |

### 3. Unreachable API

| Check | Result |
|-------|--------|
| A server action whose API call fails shows "Couldn't reach the server…" | not tested: there was no way to make one call fail without stopping the shared API. The axios client has no timeout, and every argument that reaches a URL or header is checked first. By the code (`apps/web/src/lib/api.ts`), a failure with no response becomes "Couldn't reach the server. Check your connection and try again." |

### 4. Password rules (BUG-0181, BUG-0182)

| Check | Result |
|-------|--------|
| Web staff-invite accept, as a new person: "password1" | pass: "This password is too common. Choose one that is harder to guess." |
| Web staff-invite accept: 37 "é" (74 bytes) | pass: "This password is too long. Use fewer characters, or fewer accented letters and emoji." |
| API staff-invite accept, activate, reset-password: "password1" and 37 "é" (each twice) | pass: 400 `VALIDATION_FAILED` with those messages |
| Web activate, member-activate (390), reset-password: "password1" and 37 "é" | fail (BUG-0192): refused, but the page says "This activation link is invalid or has already been used." / "This reset link is invalid or has expired." |
| A strong password then works on each (web staff accept, API staff accept, web and API activate, web member-activate, web and API reset) | pass |
| Mobile BUG-0180 message | not tested: mobile only, pending the mobile re-test |

### 5. Other checks

| Check | Result |
|-------|--------|
| `awardBadge` replayed with the second argument missing, `null`, `"x"` or `{}` (owner and staff) | pass: "Member or badge not found.", no 500, no badge awarded |
| Sign-in (owner, staff, through the form) and sign-out (goes to `/`, cookies cleared) | pass |
| Register a member (owner 1440, staff 390): renew, suspend, reactivate | pass |
| Check in and out (owner 1440 dialog and member page, staff 390) | pass |
| Plan edit (owner 1440) | pass |
| Staff invite (owner 1440, two invitations, Invite pending rows) and accept | pass |
| Admin console sign-in with password and TOTP, twice; sign-out (Back and dashboard URLs go to `/login`, cookie cleared) | pass. One sign-in just before the machine restart stopped before the code step; it worked straight after the restart and wasn't repeatable |

### Bugs

| Id | Change |
|----|--------|
| BUG-0181 | fixed (`sec/hardening-round@a11c781`) |
| BUG-0182 | fixed on the API and web staff-invite accept; the web activate and reset messages are BUG-0192 |
| BUG-0184 | fixed |
| BUG-0183 | still open: the chart part. Plan, check-in and chat pass |
| BUG-0180 | note added: pending the mobile re-test |
| BUG-0192 (new, medium) | Web activate and reset-password pages say the link is invalid when only the password was refused |

### Notes

- Members are rate-limited to 5 bulk imports per gym per hour. The second direct import ran after the restart.
- No password, token, TOTP secret or code was printed, logged, screenshotted or written to the repo. The throwaway
  link tokens and the browser sessions stayed in the session scratchpad and were deleted at the end.
