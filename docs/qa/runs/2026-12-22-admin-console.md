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
