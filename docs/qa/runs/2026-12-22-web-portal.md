# Web portal and admin console test runs — 2026-12-22

## Run 1: re-test of the web fix round (BUG-0135 to BUG-0151) and regression pass

- **Build:** `fix/web-portal-round@ad99905` (merge of `fix/web-ui-bugs` and `fix/web-api-bugs`). Local dev servers:
  API on 9001, portal on 9002, admin console on 9003, local database with the dev fixtures. The servers weren't
  restarted (the API's `nest start --watch` reloaded once on its own while the smoke suite was building).
- **Browser and widths:** Chromium (Playwright 1.65), 1440 x 900, plus 390 x 844 for the phone checks. BUG-0140 with
  `timezoneId: 'Asia/Manila'` (UTC+8).
- **Who:** `qa-web-portal` agent, second run for the area (first: `2026-12-15-web-portal.md`)
- **Scope:** each of the 17 fixes reproduced with its original steps at least twice, per role where it matters, plus
  the API directly; then the smoke suite and a quick look through the pages the fixes touched.
- **Test data:** two throwaway members (`qa+r2noplan@`, `qa+r2_under%x@example.com`), the plan "QA Web Plan", three
  "QA R2" announcements, two staff invitations and the Bench press leaderboard lift (with its ladder and cycle). All
  were removed at the end (members through Remove member in the portal). Opening hours are back to 00:00–23:59 and
  the gym's links are unchanged.
- **AI:** not used.

### Smoke suite (`cd e2e && pnpm exec playwright test`)

The first `pnpm exec playwright test` didn't start: there was no production build. `test:full` (fresh `gym_saas_e2e`
database and builds) would overwrite the `.next` folders the running dev servers use, so the suite ran from a
scratch copy of this checkout (same commit, shared `node_modules`) on ports 9041–9043. The copy was deleted
afterwards.

| Result | Detail |
|--------|--------|
| fail (BUG-0152) | 10 passed, 1 failed, 2 did not run. "owner registers a member" can't find the plan `E2E Monthly <tag> · 30d · ₱1000`: the form now shows `₱1,000.00` (BUG-0150 fix) and `e2e/global-setup.ts` still builds the old label. "checks the member in" and "renews" were skipped |
| pass | With the label changed to `₱1,000.00` in the scratch copy only, all 13 passed (web and admin) |

### Re-tests

| Bug | Check | Result |
|-----|-------|--------|
| BUG-0135 | WA-W57 Sidebar shows "Dev Manager / Owner" and "Dev Staff / Staff"; greeting "Good afternoon, Dev"; the name is still there after an expired session is refreshed (WA-W66) | pass (fixed) |
| BUG-0136 | WA-W58 `/NOSUCHGYM/login` says "Code not found…" with Change code and no form; `DEVGYM` and `devgym` show the form | pass (fixed) |
| BUG-0137 | WA-W59 390 px, owner and staff: focus moves into the drawer, Tab stays inside, Escape closes it and focus returns to Open menu; `aria-expanded` follows | pass (fixed) |
| BUG-0138 | WA-W29 Unknown uuid, `not-a-uuid` and another gym's member id show "Member not found" with Back to members inside the dashboard | pass (fixed) |
| BUG-0139 | WA-W35 Choosing the plan fills Amount paid with 1500.00 (owner and staff); still editable | pass (fixed) |
| BUG-0140 | WA-W44, WA-W62 Browser in Asia/Manila: scheduled Dec 25 09:30 to Dec 31 18:00 saved as 01:30Z / 10:00Z; two edits each of two announcements kept 01:30Z / 10:00Z and the form showed local times; a published-now one kept its minute | pass (fixed) |
| BUG-0141 | WA-W48 Bench press on, save, off, save, twice: removed from the leaderboard and the ladders, off after reload, DB `is_active = false`; on again works | pass (fixed) |
| BUG-0142 | WA-W55 The 14 fields show 00:00 / 23:59; Save hours unchanged saves; Monday 06:00–22:00 saves and shows after reload | pass (fixed) |
| BUG-0143 | WA-W20 Staff: no New plan, Edit, Deactivate ("Ask your gym owner to add or change them.") and no Remove member; owner keeps them; trainer goes to "Trainers use the mobile app". API refuses staff and trainer: create plan, edit plan, deactivate plan (403 `gym.settings`), delete member (403 `members.delete`) | pass (fixed) |
| BUG-0144 | WA-W25 API: 400 `VALIDATION_FAILED` for each case, nothing saved. Portal: register name, plan name, price, duration, announcement title and the Facebook link show the API text ("fullName must be shorter than or equal to 100 characters (Ref: …)" and so on); the Settings save answers 500 from the server action | fail (BUG-0144, still open) |
| BUG-0145 | WA-W40 Duration 99999999 is refused (limit 3660 days), so registration can't overflow; the message is the raw API text (BUG-0144) | pass (fixed) |
| BUG-0146 | WA-W24 Expiry 5 days ago: "Expiry date cannot be in the past" (API 422); no member created | pass (fixed) |
| BUG-0147 | WA-W36 Renew without a plan asks for a plan; amount 20000000 stopped by the field's max; invite name stops at 100 characters; `javascript:` link says "Enter the full Facebook link, starting with https://" | pass (fixed) |
| BUG-0148 | WA-W26 `abcdef` and `0912abc4567` refused by the form (with a hint) and by the API (400) | pass (fixed) |
| BUG-0149 | WA-W28, WA-W64 `_`, `%`, `Q%`, `QA_R2`, `\` find nothing in DEVGYM; with a member named "QA R2 Under_score 50%", `_`, `%` and `50%` find only them | pass (fixed) |
| BUG-0150 | WA-W41 `₱1,500.00` and `₱499.50` on Plans, register and renew plan lists, Renewals and the member page | pass (fixed) |
| BUG-0151 | WA-W61 8 tabs plus 8 parallel fetches with an expired access token: staff 3 of 3 runs and owner 5 of 6 runs stayed signed in with one refresh. In one owner run, two of the eight tabs got 307 to `/` with the cookies deleted (signed out). The same expired cookie sent again 3, 4, 6 or 11 s after the first request is signed out; 0 to 2 s is fine | fail (BUG-0151, still open) |

### Regression pass

| Check | Result |
|-------|--------|
| WA-W15 to WA-W17 Every page per role (owner all, staff without Billing, Staff and Settings, trainer to "Trainers use the mobile app"); no "Internal server error", raw permission text or crash on any page | pass |
| WA-W30 Staff check a member in from the top bar | pass |
| WA-W32 Staff suspend after confirming, then reactivate | pass |
| WA-W33 Staff renew with a plan; Renewals lists it with ₱1,500.00 | pass |
| WA-W37 Owner removes two members from the member page | pass |
| WA-W39 Owner creates a plan (499.50, 14 days) | pass |
| WA-W63 Opening hours with close before open | fail (BUG-0153) |
| WA-W65 Members footer for a single result reads "1–1 of 1 members" | fail (BUG-0154) |
| Phone at 390 px: menu drawer navigation closes the drawer; Members, Renewals, Plans, Announcements, Settings, Staff and Leaderboard config have no sideways scroll (owner and staff) | pass |

### Admin console

| Check | Result |
|-------|--------|
| WA-A04 Signed out, `/` and `/dashboard` go to `/login` | pass |
| WA-A01 to WA-A03 First sign-in with the authenticator, sign-in with a code and gym list, verify a payment (smoke suite, its own admin) | pass |
| WA-A06 Pages after sign-in on the local servers | blocked (the local database has one admin whose password and authenticator aren't available to the agent; MFA) |

## Bugs filed

| Id | Severity | Title |
|----|----------|-------|
| BUG-0152 | medium | E2E smoke "owner registers a member" fails: the fixture plan label still expects "₱1000" after the price format change |
| BUG-0153 | low | Settings: opening hours with close before open shows raw "closeTime must be after openTime (day 1)", and the save answers 500 |
| BUG-0154 | low | Members list footer reads "1–1 of 1 members" for a single result |

Board updates: BUG-0135 to BUG-0143 and BUG-0145 to BUG-0150 set to fixed (`fix/web-portal-round@ad99905`) with a
verification note. BUG-0144 and BUG-0151 stay open with notes and, for BUG-0144, new screenshots.

## Not tested, and why

- **Admin console after sign-in** on the local servers (above).
- **Leaderboard lift toggle as staff:** done as owner only; staff were checked against the same page in the first run.
- **Insights assistant:** not touched by the fixes.

## Notes

- BUG-0151: the fix shares one refresh between requests that arrive together, and that works in a real browser most
  of the time. The remaining failure needs a request that reaches the middleware about 3 s or more after the first
  refresh while still carrying the old cookie (seen with eight tabs on the dev server). That's far shorter than the
  10 s shared window in `middleware.ts`.
- The invite form's 100-character limit cuts a longer name without a message (the invite is saved with the first
  100 characters). Not filed.
- No secrets were printed. Scripts and screenshots are in `.qa-output/web/r2/` and `.qa-output/web/shots/r2-*`
  (gitignored).

## Run 2: re-test of BUG-0144 and BUG-0151 to BUG-0154, and a quick regression

- **Build:** `fix/web-portal-round@9c367e8` (adds `fix/web-round2`). Local dev servers on 9001 (API), 9002
  (portal) and 9003 (admin console), local database with the dev fixtures. The servers weren't restarted and nothing
  was built in this checkout.
- **Browser and widths:** Chromium (Playwright 1.65), 1440 x 900 and 390 x 844. BUG-0151 also with Node `fetch`.
- **Who:** `qa-web-portal` agent, third run for the area.
- **Scope:** each open bug reproduced at least twice, per role where it matters; then a quick regression per role at
  both widths. The smoke suite wasn't run here (it runs separately; a build in this checkout would break the dev
  servers).
- **Test data:** four throwaway members (`qa+r3reg-<role>-<width>@example.com`), five "QA" plans (including two saved
  by the first BUG-0144 pass, see the notes), four "QA R3" announcements, 21 "QA R3 Approval" channels with one join
  request each from the fixture member, 21 owner messages in General reported by the fixture member, and one
  check-in of Dev Member. Members were removed through Remove member in the portal; the queue items were declined
  and removed through the API, then the channels, messages, reports, announcements, plans and the check-in were
  deleted from the local database. The gym description and opening hours (00:00–23:59) are back as they were.
- **AI:** not used.

### Re-tests

| Bug | Check | Result |
|-----|-------|--------|
| BUG-0144 | WA-W25, WA-W67 Three passes (two at 1440 px, one at 390 px) with `maxlength` and `max` removed, so each value reached the server action: register name 303 and email 295; new plan and plan edit name 303, price 99999999999, duration 99999999, description 2100; announcement title 303 and content 10100; Settings Facebook and Instagram links of 600+ and description 2100. Each shows a plain message ("Full name can be at most 100 characters.", "Price can't be more than ₱10,000,000.", "The Facebook link can be at most 500 characters." and so on), no request answered 500, nothing saved. The API answers 400 `VALIDATION_FAILED` to all eleven directly | pass (fixed) |
| BUG-0144 | WA-W68 Email `qa+r3@localhost` (the browser accepts it, the API doesn't), twice: "Some of the details are too long, too large or not valid. Check them and try again." | pass |
| BUG-0151 | WA-W61 `race.mjs`, 8 tabs plus 8 parallel fetches with an expired access token: staff 3 of 3 and owner 4 of 4 runs stayed signed in, two rotations per run | pass (fixed) |
| BUG-0151 | WA-W69 Same expired cookie again after 5000 ms, owner and staff (`race-late.mjs` and a longer copy): 307 to the same URL with `refresh_retry=1` and no cookie deleted; the retry with the newer cookies answers 200. With the old cookies only, retries 2 and 3 get 307 again and the next one signs out | pass |
| BUG-0151 | WA-W70 Staff refresh token presented again after 35 s: 307 to `/` with the cookies deleted, and no active staff refresh token left. Sign out from the sidebar, twice: back to `/`, no token cookies, the old refresh token refused | pass |
| BUG-0152 | Read only: `e2e/global-setup.ts` now expects `E2E Monthly <tag> · 30d · ₱1,000.00`, which matches the register form's format (seen live as `QA R3 Plan · 30d · ₱750.00`) | not tested (the suite is run separately; left open on the board until then) |
| BUG-0153 | WA-W63 Twice (1440 and 390 px): Monday 23:00–05:00 says "Monday: closing time must be after opening time." by Save hours and in a toast; Wednesday 10:00–10:00 and 18:00–09:00 name Wednesday. No request sent, database unchanged. Monday 06:00–22:00 saves and shows after reload | pass (fixed) |
| BUG-0154 | WA-W65, WA-W71 Owner and staff, 1440 and 390 px: Members "1 member" and "4 members" on one page, "1–25 of 26 members" and "26–26 of 26 members"; Check-ins "1 check-in", "1–25 of 43 check-ins", "26–43 of 43 check-ins"; with 21 items each, Join requests "1–20 of 21 requests" / "21–21 of 21 requests" and Reports "1–20 of 21 messages" / "21–21 of 21 messages" | pass (fixed) |

### Regression pass

Owner and staff, each at 1440 and 390 px.

| Check | Result |
|-------|--------|
| WA-W24 Register a member with a plan (double click): one member saved per email, member page opens. The toast says "Member registered, but the invite email could not be sent." (no mail service on the local servers) | pass |
| WA-W39 Owner creates a plan (321.25, 10 days, double click: one saved) and edits its name and price (₱400.00); staff see no New plan or Edit | pass |
| WA-W44 Create an announcement (double click: one saved) and edit its title, owner and staff | pass |
| Settings profile: owner changes the description, it shows after reload, restored; staff go to the dashboard | pass |
| WA-W55 Opening hours save (above) | pass |
| WA-W30 Staff check Dev Member in (double click: one check-in), then check out at 390 px | pass |
| Phone at 390 px: Register member, the member page, Plans, Announcements, Settings and Check-ins have no sideways scroll (owner and staff) | pass |

### Admin console

Not repeated (no local admin sign-in, MFA). The admin pages' footer change (`gyms`, `invoices`, `users`) wasn't
checked.

## Bugs filed (Run 2)

None.

Board updates: BUG-0144, BUG-0151, BUG-0153 and BUG-0154 set to fixed (`fix/web-portal-round@9c367e8`) with a
verification note. BUG-0152 stays open with a note until the suite result is in.

## Not tested, and why (Run 2)

- **Smoke suite and BUG-0152:** run separately by the person who launched this run.
- **Admin console:** MFA, as in Run 1; the admin list footers (same `Pagination` change) are unchecked.
- **Trainer:** not needed for these fixes; the trainer still goes to "Trainers use the mobile app".

## Notes (Run 2)

- The first BUG-0144 pass removed `maxlength` only inside `[role=dialog]`, which isn't the element around the plan
  form, so `fill()` was cut at the field's limit and three plans were saved with 100-character names or a
  2000-character description. That is the normal `maxlength` behaviour, not a bug; the later passes stripped the
  limits page-wide.
- The chat queues (Join requests, Reports) show no count line when everything fits on one page; Members and
  Check-ins do ("1 member", "4 members"). Not filed: nothing in the docs asks for it.
- Opening hours name only the first invalid day when several are wrong.
- At the start of the BUG-0151 runs the stored owner refresh token had already been revoked (at 06:23 UTC, before
  this run), so the first owner race went to `/`. After a fresh sign-in all owner runs passed.
- No secrets were printed. Scripts and screenshots are in `.qa-output/web/r3/` and `.qa-output/web/shots/r3-*`
  (gitignored).
