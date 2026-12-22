# Admin console test run — 2026-12-22

## Run 1: first exploration of the admin console

- **Build:** `integ/beta-round@d40083a`. Local dev servers already running from this checkout: API on 9001, admin
  console on 9003, local database with the dev fixtures. Nothing was restarted or built; the smoke suite was not run
  (a build would replace the `.next` folder the dev server uses).
- **Browser and widths:** Chromium (Playwright 1.65), 1440 x 900, 768 x 1024 and 390 x 844; light and dark colour
  scheme. API checks with `fetch` against 9001 and the console's `/api/admin/*` routes.
- **Who:** `qa-web-portal` agent, first run for area `admin-console`.
- **Sign-in:** the QA admin `qa-admin@example.test` from `pnpm exec tsx db/qa/admin-qa.ts create`, through
  `db/qa/with-fixture-env.sh` and `currentTotp` from `db/qa/totp.ts`. No password, code, secret or token was printed,
  logged, screenshotted or written to the repo. The browser session was kept in a mode-600 file in the agent's
  scratchpad and deleted at the end. A staff and an owner token for DEVGYM were fetched inside the wrapper for the
  authorization checks and never printed. `admin-qa.ts delete` ran at the end; `db/qa/.admin-qa.env` is gone.
- **Test data:** five QA gyms created through the console (QAADM1 "QA Admin Gym", QAADM2 "QA Trial Gym", QAADM3 from
  the lead "QA Lead Gym 1", and QAVAL1 / QAVAL2 created by BUG-0156 with blank names), their owners
  (`qa+…@example.com`), organizations, subscriptions and invoices; two leads ("QA Lead Gym 1" and "2") through
  `POST /public/signup-requests`; three QA subscription plans. The console has no way to delete a gym, so the gyms,
  organizations, owners, subscriptions, invoices and leads were removed from the local database in one transaction;
  the plans were deleted through the console and the BFF. The QA invoice was set to Awaiting verification in the
  database (the owner can't sign in before activating), and its payment was then rejected and verified in the console.
  DEVGYM and the other fixture gyms, users and invoices were not changed. The AI allowances were not saved (invalid
  values only). The throwaway email `qa-lockout@example.test` (no account) was used for the lockout check.
- **AI:** not used.

### Sign-in and session

| Check | Result |
|-------|--------|
| Signed out, `/`, `/dashboard` and every dashboard URL (gyms, gyms/new, a gym id, leads, payments, invoices, users, plans) go to `/login` | pass (an unknown path like `/dashboard/nope` shows the Next 404) |
| Signed out, the console's `/api/admin/*` routes answer 401 | pass |
| Wrong password and an unknown email both say "Invalid email or password" | pass |
| Wrong authenticator code: "That code didn't work…", stays on the code step | pass |
| Letters in the code (pattern removed): "Enter the 6-digit code from your authenticator app." | pass |
| A code that was already used, in the same browser and in a second browser: refused | pass |
| Start over goes back to the password step | pass |
| A code from the next 30-second step signs in; `/login` while signed in goes to `/dashboard` | pass |
| `admin_token` cookie is httpOnly, SameSite Strict, 60 minutes; the MFA step cookie is removed | pass |
| Sign out goes to `/login`, the cookie is removed, Back and dashboard URLs go to `/login` | pass |
| The access token from before sign-out still works on the API for its hour | not a bug (access tokens are not revoked by design, `docs/progress/2026-12-09-security.md`) |
| Rate limit: 9 wrong passwords say "Invalid email or password", the 10th within a minute is refused (429) | pass |
| The 15-minute lock is per account: the throwaway email stays locked; the QA admin signs in after about a minute | pass |
| The 429 message for the one-minute route limit | fail (BUG-0169: says "Wait 15 minutes") |
| Expired admin cookie: every dashboard URL goes to `/login` | pass |
| An unexpired cookie the API refuses (bad signature, as after a secret rotation) | fail (BUG-0165) |

### Pages

| Check | Result |
|-------|--------|
| Every nav page loads at 1440, 768 and 390 px: Overview, Gyms, Invite gym client, Leads, Payments, Invoices, Users, Plans | pass |
| Overview numbers | fail (BUG-0167: Total users counts deleted accounts) |
| Gyms search by name, code; no match; `%` and `_` match only themselves; status filters All, Active, Pending, Suspended; an unknown `status` is ignored; `page=abc` and `page=-1` show page 1 | pass |
| Gyms search over 100 characters | shows "Couldn't load gyms. Check that the API is running" (noted with BUG-0166's out-of-range states, low) |
| Gyms footer: one page reads "4 gyms"; "1 gym" for one result | pass |
| Users footer: "1–20 of 36 users", "21–36 of 36 users"; search; no-match state | pass |
| Range across several pages for gyms (only 4 gyms; page size 20 is fixed) | not tested (would need 17 more gyms); the same `Pagination` reads correctly on Users |
| Out-of-range pages (`gyms?page=2`, `users?page=3`, `invoices?page=99`, `invoices?page=abc`) | fail (BUG-0166) |
| Search box and filter keep their state on reload; filter changes replace the URL (Back leaves the list) | pass |
| Invite gym client: pay-first gym (invoice, "locked until they pay"), trial gym (14 days), one gym on a double click | pass |
| Invite gym client: errors from the API | fail (BUG-0155: always "Failed to create gym") |
| Invite gym client: blank (spaces) gym and owner names | fail (BUG-0156) |
| Invite gym client: trial days field clamps to 1–365 | pass (2.5 is kept and then refused by the API with the generic error, BUG-0155) |
| Invite email locally: "could not be sent. Use Resend invite" | expected locally (no mail provider) |
| Gym detail: counts, details, subscription, member cap, branding preview at 1440 and 390 px | pass |
| Suspend after confirming (Escape cancels), toast "Gym suspended", then Activate (QA gym only) | pass |
| Extend trial by 3 days: Jan 5 to Jan 8 2027; the API refuses -1, 2.5 and 366 | pass |
| Unknown or invalid gym id in the URL | fail (BUG-0168: bare 404 outside the console) |
| Payments: QA invoice listed with reference and method; Reject needs a reason (button off when empty or spaces); Reject sends it back to Open with the reason | pass |
| Payments: reject reason over 300 characters | fail (BUG-0161: raw API text) |
| Payments: Verify after confirming; it leaves the queue, Invoices shows Paid, the subscription is Active; a second verify is a no-op | pass |
| Verify records the admin | fail (BUG-0164) |
| Invoices list | pass at 1440 and 768 px; fail at 390 px (BUG-0158) |
| Leads: two QA leads; Mark contacted; Reject with a note; Convert pre-fills the form and the lead shows Converted | pass |
| Leads: reject note over 500 characters | fail (BUG-0161: raw API text) |
| Plans: create (one on a double click), delete after confirming with toast | pass |
| Plans: validation | fail (BUG-0160, BUG-0161) |
| Plans: editor modal keyboard | fail (BUG-0162) |
| Plans: AI allowances refuse -1, abc, 1001, 1.234 and empty with "Use a dollar amount from 0 to 1000." | pass |

### Layout, keyboard and theme

| Check | Result |
|-------|--------|
| Sign-in banner: "INTERNAL · DEVELOPMENT" at 390 px, "INTERNAL · VERSOLUTIONS CONSOLE · DEVELOPMENT" at 768 and 1440 px; VerSolutions wordmark only, no placeholder logo | pass |
| No sideways page scroll at 390 px | fail on Gyms (BUG-0157); pass on the other pages |
| Dark colour scheme | the console has no dark theme (light only, dark sidebar by design); pages render correctly with the OS in dark mode |
| Keyboard: sign-in order email, password, Continue; sidebar, Sign out, search, page actions, filters and rows all reachable with visible focus rings | pass |
| ⌘K and Ctrl+K open the palette with focus in the search; typing "payments" and Enter opens Payments; Escape closes | pass |
| Phone menu drawer keyboard | fail (BUG-0163) |
| Confirm and prompt dialogs (suspend, verify, reject, delete plan): Escape cancels | pass |
| Field labels and link names | fail (BUG-0170) |

### Tenancy and authorization

| Check | Result |
|-------|--------|
| DEVGYM staff and owner tokens, no token and a garbage token on `GET /admin/stats`, `/admin/gyms`, `/admin/users`, `PATCH /admin/gyms/:id/status`, `POST /admin/invoices/:id/verify`: 401 | pass |
| A staff token placed in the `admin_token` cookie through the console BFF: 401 | pass |
| The admin MFA step token on admin routes and gym routes: 401 | pass |
| The admin token on gym routes (`GET /gyms/<DEVGYM>/members`: 401 "Invalid or expired token"; `GET /gyms/<DEVGYM>`: 404); as a refresh token: 401 | pass (admin and gym tokens are separate audiences, `SystemAdminGuard`) |
| Console BFF: a cross-site Origin and a missing Origin on a PATCH get 403; `text/plain` gets 415 | pass |
| Unknown and non-UUID ids on the admin API | fail (BUG-0159: 500) |

### Bugs filed

| Id | Severity | Title |
|----|----------|-------|
| BUG-0155 | medium | Invite gym client always says "Failed to create gym"; the API's reason is never shown |
| BUG-0156 | medium | A gym and owner name of only spaces are accepted; the gym and organization are created with a blank name |
| BUG-0157 | medium | Gyms list at 390 px: the whole page scrolls sideways by about 300 px |
| BUG-0158 | medium | Invoices table at 390 px: Due and Paid columns are cut off and cannot be reached |
| BUG-0159 | medium | Admin API returns 500 for an unknown or non-UUID id |
| BUG-0160 | medium | Subscription plans API: empty or 5000-character name accepted; large price or sort order gives 500 |
| BUG-0161 | low | Raw API validation text shown in admin forms (plans, payment reject, lead reject) |
| BUG-0162 | medium | Plan editor modal: Escape doesn't close it, focus isn't moved into it or kept there, the close button has no name |
| BUG-0163 | medium | Phone menu drawer: focus stays behind it, Tab leaves it, Escape doesn't close it |
| BUG-0164 | medium | Verified payments do not record which admin verified them |
| BUG-0165 | medium | A session the API refuses shows "Check that the API is running" and empty lists instead of going to sign-in |
| BUG-0166 | low | Out-of-range page: "No gyms yet" and "41–36 of 36 users" |
| BUG-0167 | low | Overview "Total users" counts deleted accounts |
| BUG-0168 | low | Unknown gym id opens a bare Next.js 404 outside the console |
| BUG-0169 | low | Sign-in says "Wait 15 minutes" when the wait is one minute |
| BUG-0170 | low | Form labels not tied to their fields; every gym row's link is just "Open" |

Each was reproduced at least twice before filing, except BUG-0164 (one verified invoice, confirmed in the database
and in the code).

### Notes

- The Next.js dev indicator covers "Sign out" at the bottom of the sidebar; dev only.
- On a gym page the details card and the subscription card touch (no gap). Cosmetic, not filed.
- Scripts: `.qa-output/admin/` (gitignored). Screenshots: `.qa-output/admin/shots/`.

## Run 2: re-test of BUG-0155 to BUG-0170, payment state checks and a quick regression

- **Build:** `integ/beta-round@d4a4188`. The same dev servers as Run 1 (API 9001, web 9002, admin 9003) were already
  running from this checkout. Nothing was restarted or built; the e2e suite was not run.
- **Browser and widths:** Chromium (Playwright 1.65), 1440 x 900, 768 x 900 and 390 x 844. API checks with `fetch`
  against 9001.
- **Who:** `qa-web-portal` agent, area `admin-console`.
- **Sign-in:** the QA admin `qa-admin@example.test` from `admin-qa.ts create`, through `db/qa/with-fixture-env.sh` and
  `currentTotp`. No password, code, secret or token was printed, logged, screenshotted or written to the repo. The
  browser session was kept in a mode-600 file in the agent's scratchpad and deleted at the end; `admin-qa.ts delete`
  ran at the end and `db/qa/.admin-qa.env` is gone. The lockout checks used throwaway emails
  (`qa-lock-r2-1@example.test` to `-3`, no account), so the QA admin was never locked.
- **Test data:** QA gyms QATRIM ("  QA Trim  ") and QATRIM2 through the API, QATRIALR2 (trial) and QALEADR2 (from the
  lead "QA Lead R2 1") through the console, and QAAAAAAAAAAA ("QA Invite Form"), created when the 13-character code
  was cut to 12 by the field; their owners (`qa+…@example.com`), organizations, subscriptions and invoices. One extra
  invoice (`QA-INV-R2-2`) was inserted as Awaiting verification, a QA invoice was set to VOID and later to Awaiting
  verification in the database, and a QATRIM subscription's period was moved into the past to test the period
  extension. Three leads "QA Lead R2 1" to "3" through `POST /public/signup-requests`; an inactive billing plan
  "QA Inactive" inserted and deleted; QA subscription plans created and deleted through the API and the console. All
  of it was removed from the local database in one transaction (gyms, organizations, owners, subscriptions, invoices,
  leads), and the counts were back to Run 1's end state (4 gyms, 4 organizations, 35 users, 5 invoices, no QA plans or
  leads). DEVGYM, the other fixture gyms and the fixture users were not changed.
- **AI:** not used.

### Bug re-tests (each original case reproduced twice)

| Bug | Check | Result |
|-----|-------|--------|
| BUG-0155 | Invite gym client: taken code, 2-character and hyphen codes, bad email, 1-character owner, names of only spaces, no plan, taken owner email: plain message on the field, first such field focused | pass (13 characters and 101 characters can't be typed: maxLength 12 and 100) |
| BUG-0155 | An email the form accepts but the API refuses (`qa@example.c`) | fail (BUG-0176: generic message, no field, focus on the page) |
| BUG-0156 | Names of only spaces: 400 `VALIDATION_FAILED`, no gym or organization; `'  QA Trim  '` saved as "QA Trim", slug `qa-trim` | pass |
| BUG-0157 | Gyms at 390 px: no page scroll; the table scrolls in its box, every column reachable | pass |
| BUG-0158 | Invoices at 390 px: Due and Paid reached by scrolling the table | pass |
| BUG-0159 | `abc` on gym status, detail, extend trial, resend invite, invoice verify and reject, plan edit and delete, signup request get and status: 400 `INVALID_ID`; the all-zero id: 404 with the matching code | pass |
| BUG-0160 | Empty, spaces-only and 5000-character plan names, `priceMonthly` 1e9 and -1, `sortOrder` 1e12, member limit 0 and 1.5, on create and edit: 400, never 500 | pass |
| BUG-0161 | Reject reason stops at 300, lead note at 500, both save; plan editor messages plain; no raw API text seen | pass |
| BUG-0162 | Plan editor: native modal dialog, focus in, nothing behind it reachable by Tab, Escape closes, focus back on New plan; plain messages for a negative price, member limit 0, 1.5 and 99999999999, a non-numeric sort order, an empty name | pass |
| BUG-0162 | Plan values between the console's limits and the API's (price 20,000,000, member limit 5,000,000, sort order -1 or 5000) | fail (BUG-0176) |
| BUG-0163 | Phone drawer: focus in, Tab and Shift+Tab stay inside, Escape closes, focus back on Open menu, `aria-expanded` follows | pass |
| BUG-0164 | `invoices.verified_by` is the admin's id (API and console verify) | pass |
| BUG-0165 | Bad-signature cookie on Overview, Gyms, Payments, Invoices, Plans, a gym page, Leads, Users, Invite: `/login?session=ended`, "Your session has ended"; a client action with a refused cookie: the same | pass |
| BUG-0165 | Only a network failure says the server can't be reached | pass for a browser request (aborted with connection refused: "Couldn't reach the server…"); not tested for a server-side load (needs the shared API stopped) |
| BUG-0166 | `gyms?page=2` (7 gyms), `users?page=3`, `invoices?page=99`, `invoices?page=abc`, and `-2`, `1.5`, a 20-digit page: last page or page 1; search boxes stop at 100 characters | pass |
| BUG-0167 | Overview Total users (35) = Users total = users without `deleted_at` | pass |
| BUG-0168 | `/dashboard/gyms/abc`, the all-zero gym id: "Gym not found" in the console; `/dashboard/nope`: "Page not found" in the console | pass (root `/nope` still shows the Next 404, out of scope) |
| BUG-0169 | A no-code 429 says "Wait a minute"; a locked throwaway email (`LOGIN_LOCKED`) says 15 minutes | pass |
| BUG-0169 | 10 failures in a minute, then another try: the route throttle answers first ("a minute") although the email is locked for 15 minutes | fail (BUG-0175, seen in 2 of 3 runs; the third got `LOGIN_LOCKED` and said 15 minutes) |
| BUG-0169 | `LOGIN_RATE_LIMITED` (30 a minute per account) | not tested (the 10-a-minute route throttle answers first from one IP) |
| BUG-0170 | Labels focus their fields on Invite gym client and the plan editor; legends; `aria-pressed`; rows "Open <name>"; plan cards "Edit <name>", "Delete <name>" | pass |
| BUG-0170 | Gym page extend-trial days input | fail (BUG-0178: no name) |

### Payment checks

| Check | Result |
|-------|--------|
| Verify a VOID invoice: 409 `INVOICE_NOT_PAYABLE`, subscription row unchanged, invoice still VOID (twice) | pass |
| Three verifies at once on an Awaiting invoice whose subscription period had ended: all 200, paid once, period moved once (to a month from now), `verified_by` set; a fourth verify is a no-op (twice) | pass |
| Reject after verify, and reject on a VOID invoice: 409 `INVOICE_NOT_AWAITING` | pass |
| Invite a gym onto an inactive billing plan: 404 `PLAN_NOT_FOUND`, no gym (twice) | pass |
| `subscriptions.updated_at` after verify and extend trial | fail (BUG-0177: never changes) |

### Quick regression

| Check | Result |
|-------|--------|
| Sign-in with password and TOTP; a code from the next step for a second sign-in | pass |
| Sign out: cookie removed, Back and dashboard URLs go to sign-in, reload stays there | pass |
| Gyms search by code (URL `?search=`), status filter Suspended; Users Next and Previous ("21–40 of 40"), search `qa+` | pass |
| Invoices search | not tested (Invoices has no search box); Invoices paging not tested (9 invoices, page size 20) |
| Invite a trial gym (one gym on a double click, 14 days); Extend trial by 3 days twice (end date +6 days) | pass |
| Suspend after confirming (Escape cancels), then Activate, on a QA gym | pass |
| Payments: Verify after confirming; the invoice is Paid, the subscription Active, it leaves the queue | pass |
| Leads: Mark contacted, Reject with a note, Convert (form pre-filled, lead shows Converted) | pass |
| Plans: create (one plan on a double click), edit (name, member limit), delete after confirming | pass |
| ⌘K and Ctrl+K: open, type, Enter navigates; Escape closes a fresh palette | pass (Escape with text typed needs two presses: BUG-0172, not re-filed) |
| 390, 768 and 1440 px: no sideways page scroll on Overview, Gyms, a gym page, Payments, Invoices, Users, Plans, Leads | pass |

### Bugs

Fixed and closed on the board (`fixedIn: integ/beta-round@d4a4188`): BUG-0155 to BUG-0170.

Filed:

| Id | Severity | Title |
|----|----------|-------|
| BUG-0175 | low | Sign-in says "Wait a minute" after 10 failed attempts, but the email is locked for 15 minutes |
| BUG-0176 | low | Admin forms accept values the API refuses, then show a generic message that names no field (plan price, member limit, sort order; invite email) |
| BUG-0177 | low | `subscriptions.updated_at` never changes: verify payment, extend trial and renewals leave it at the creation time |
| BUG-0178 | low | Gym page: the extend-trial days input has no label |

### Notes

- The admin verify route also pays an OPEN invoice (`PAYABLE_INVOICE_STATUSES` includes OPEN for a gateway). The
  console only lists Awaiting invoices, so this isn't reachable from the UI. Not filed.
- Verify responses differ in shape: the request that pays returns `organizationId`, the no-op repeats don't. Not filed.
- A `?search=` longer than 100 characters in the URL is ignored and the full list is shown. Not filed.
- Scripts: `.qa-output/admin/r2/` (gitignored). Screenshots: `.qa-output/admin/shots/r2-*.png`.

## Run 3: re-test of BUG-0172 and BUG-0175 to BUG-0178, and a quick regression

- **Build:** `integ/beta-round@1897ca0`. API 9001 and admin console 9003 already running from this checkout; nothing
  restarted or built.
- **Browser and widths:** Chromium (Playwright 1.65), 1440 x 900 and 390 x 844.
- **Who:** `qa-web-portal` agent.
- **Sign-in:** the QA admin from `admin-qa.ts create`, through `with-fixture-env.sh` and `currentTotp`. No password,
  code, secret or token was printed, logged or screenshotted; the browser session was kept in a mode-600 scratchpad
  file and deleted at the end. `admin-qa.ts delete` ran at the end; `db/qa/.admin-qa.env` is gone.
- **Test data:** QA gyms created through the API (trial gyms QAR3TR1–3 with 14 days, pay-first gyms QAR3P1–3 and
  QAR3T1) with their owners (`qa+r3…@example.com`), organizations, subscriptions and invoices; each pay-first invoice set
  to Awaiting verification in the database, and each subscription's `updated_at` moved an hour back before the action
  so a change shows. QA plans "QA R3 …" created through the console and deleted through the API. Throwaway sign-in
  emails `qa-lock-r3-1/2@example.test` (no account). All QA gyms, organizations, owners, subscriptions and invoices
  removed from the local database in one transaction: back to 4 gyms, 4 organizations, 5 invoices, no QA plans.
  DEVGYM and the fixtures weren't changed. The QA admin was never locked.
- **AI:** not used.

### Bug re-tests

| Bug | Check | Result |
|-----|-------|--------|
| BUG-0175 | 10 failures with a throwaway email, then more: the route throttle's 429 says "Too many attempts. Wait a minute, then try again. After repeated failures, sign-in is locked for 15 minutes." After 65 s the email gets `LOGIN_LOCKED`: "Wait 15 minutes". QA admin signs in afterwards. Twice | pass |
| BUG-0176 | Plan form, twice each: saved at price 10,000,000, member limit 1,000,000, sort order 1000, 30 features, a 200-character feature; refused in the form (no API call) with a plain message on the field (`aria-invalid`, `aria-describedby`) at price and yearly price 10,000,000.01, price 1.234, member limit 0 and 1,000,001, sort order -1 and 1001, 31 features, a 201-character feature, a name of only spaces | pass (focus stays on Create plan; not part of the bug) |
| BUG-0176 | Invite email `qa@example.c` (and `qa+…@example.c`): "Enter a valid email address, like name@example.com." on Owner email, focus there, no gym. Twice | pass |
| BUG-0177 | Extend trial by 3 days from the gym page: period end +3 days and `updated_at` set to the time of the extension (twice). Verify payment from Payments: PENDING_PAYMENT to ACTIVE and `updated_at` set (four times) | pass |
| BUG-0178 | Extend-trial input: `id="extend-trial-days"`, label "Days to add to the trial"; found by role spinbutton with that name (three gym pages) | pass |
| BUG-0172 | Palette opened with Enter, "Zed Pl" typed, one Escape closes it and focus is back on "Search pages and actions". 1440 and 390 px, twice each | pass |

### Quick regression

| Check | Result |
|-------|--------|
| Sign-in with password and TOTP (several times; a next-step code for a second sign-in) | pass |
| Gyms list (11 gyms with the QA ones), `?search=QAR3` (7), a row opens the gym | pass |
| Payments: Verify after confirming on QA invoices (four); the invoice is Paid, the subscription Active, the queue empties | pass |

### Bugs (Run 3)

Fixed and closed on the board (`fixedIn: integ/beta-round@1897ca0`): BUG-0175 to BUG-0178 (BUG-0172 with the web
portal's Run 4). No new admin console bugs; the console's sign-in form posts, so BUG-0179 (web) doesn't apply.

### Notes (Run 3)

- Scripts: `.qa-output/admin/r3/` (gitignored). Screenshots: `.qa-output/admin/shots/r3-*.png`.
