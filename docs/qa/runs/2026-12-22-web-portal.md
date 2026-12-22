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

## Run 3: the new web round (Renewals Due/History, member hub, ⌘K, phone front desk, UX round)

- **Build:** `integ/beta-round@667c4c4` (merge of `integ/web-stage`: `feat/web-renewals-hub`, `feat/web-cmdk-phone`,
  `fix/web-ux-round`). Local dev servers on 9001 (API), 9002 (portal) and 9003 (admin console), already running; not
  restarted or rebuilt. The e2e smoke suite wasn't run (it passed 13/13 on this code before this run).
- **Browser and widths:** Chromium (Playwright 1.65), 1440 x 900, 1024, 1023, 768 and 390 x 844 (390 x 600 for the
  sticky dialog footer).
- **Who:** `qa-web-portal` agent, third run for the area today.
- **Roles:** owner, staff and trainer (trainer: sign-in, redirects and the API only, as trainers use the app).
- **Test data:** 38 throwaway members (`qa+r4…@example.com`, "QA Due …", "QA Zed …", "QA Remove …", "QA R4 Reg …"),
  their expiry dates and statuses set in the database to hit each Due boundary, and three check-ins inserted with known
  durations. The plan "QA R4 Plan", six "QA R4" announcements, one staff invitation, and three join requests and three
  reports (the Run 2 chat seed). All removed at the end: members through the API's `DELETE` (accounts went with them),
  the plan, announcements and invitation from the database, the chat seed with its `clean` step. The gym profile and
  opening hours match the snapshot taken before the run (only `updated_at` changed); the logo was restored from it.
- **AI:** 1 request (owner).
- **Admin console:** the QA admin was created with `db/qa/admin-qa.ts create` and removed with `delete` afterwards.

### Renewals Due/History

| Check | Result |
|-------|--------|
| WA-W72 Due opens by default. With members ending today, +6, +7, +10, +13 and +14 days, ended 1 day ago (Active and Expired), 30 and 31 days ago, and two suspended: All has 29 (today to +13 and 1–30 days ago), never +14, −31 or suspended; oldest expiry first. "Ends today", "Expired yesterday", "Ends in 3 days". Owner and staff | pass |
| WA-W73 All 29 (1–25 and 26–29), 7 days 20, 14 days 26 (two pages), Expired 3; `?range=` set, the selected filter checked; page 2 survives refresh, Back returns to page 1 of the same filter, Forward to page 2; History is `?tab=history` and Back returns to Due. Filters use `replace`, so Back skips filter changes (not filed). A `range=junk` falls back to All | pass |
| WA-W74 Renew from a Due row: plan price pre-filled (₱1,500.00); a member with no plan must pick one, which fills the price. One renewal on a double click (owner and staff), "<name>'s membership is renewed.", the member leaves Due and is first in History with the renewer; DB status ACTIVE, expiry +30 days | pass |
| WA-W75 Dashboard "Expiring in 7 days" shows 20, the same as the 7 days filter, and links to `?range=NEXT_7_DAYS` (owner and staff; 19 and 16 after renewals) | pass |
| WA-W76 390 px: cards (no table), Renew per card, no sideways scroll; 768 px the same | pass |
| WA-W77 `GET renewals-due` answers 403 `PERMISSION_DENIED` for the trainer (all ranges), 400 for a bad range, 403 for another gym; staff 200 | pass |
| WA-W78 `?page=99` / `?page=3` on Due and Members show the empty "Nobody is due" / "No members yet" state with a footer like "2451–29 of 29"; `?page=10001` shows "Couldn't load renewals due" | fail (BUG-0171) |
| Staff without `members.details` don't see the Due list | not tested (no web role lacks it: staff have it, trainers can't open the portal; the API side is WA-W77) |

### Member detail hub

| Check | Result |
|-------|--------|
| WA-W79 Two columns at 1440 and 1024 px (membership and contact left; Recent visits, Renewal history, Badges right), one column at 1023, 768 and 390 px, no sideways scroll | pass |
| WA-W80 Check in is primary; after it, "In the gym since 4:12 PM" and a disabled "In the gym"; a double click saves one check-in; the same member from a second tab gets "This member is already checked in."; the visit shows under Recent visits. Owner and staff | pass |
| WA-W81 ⋮: owner has Suspend and Remove member (Reactivate when suspended or expired), staff Suspend/Reactivate only. Suspend and Remove ask first, Escape cancels; "Member suspended." / "Member reactivated."; while suspended Check in is hidden and Renew is primary. Staff and trainer `DELETE /members/:id` answer 403 | pass |
| WA-W82 Remove member opens Members | fail (BUG-0174, 2 of 15: stayed on the removed member, shown Active) |
| WA-W83 Expired member: no Check in, Renew is primary | pass |
| WA-W84 `/dashboard/members/not-a-uuid` and another gym's member id: "Member not found" with Back to members inside the shell (owner and staff, 1440 and 390 px). API: another gym's member 404, its check-ins empty, `memberId=not-a-uuid` 400 | pass |
| WA-W85 Empty states: "No visits yet", "No renewals yet", "No badges earned yet" | pass |
| Error states (a section that fails to load) | not tested (needs a failing API) |

### ⌘K

| Check | Result |
|-------|--------|
| WA-W86 Results by name ("QA Zed": 3), email (`qa+r4plain`) and membership number, each with a "Searching…" status then "N results"; Enter opens the member; "zzzznomatch" says "No results for …". Owner and staff | pass |
| WA-W87 Keyboard only: Tab to the button, Enter opens with focus in the input, arrows move the highlight, Escape closes and focus returns to the button; ⌘K and Ctrl+K open it | pass |
| WA-W111 Escape with text typed | fail (BUG-0172: the first Escape only clears the field; same in the admin console) |
| WA-W88 390 px: a 44 x 44 search button; the palette at the top (input at y 17), 16 px `type="search"` input, 52 px options | pass |
| WA-W89 `50%` finds only "QA Zed 50%off", `n_d` and `Un_der` only "QA Zed Un_der"; a single `%` or `_` doesn't search (2-character minimum) | pass |
| Roles without `members.view` get no member results | not tested (every web role has `members.view`) |

### Phone front desk (390 px, owner and staff)

| Check | Result |
|-------|--------|
| WA-W90 Check-in dialog: search input 16 px, 44 px, autocorrect off, Search key; rows 56 px | pass |
| WA-W91 Check-ins: tapping a row opens the member; 44 px Check out; "In 3:30 PM · 1 h 5 min"; history rows show date and time; date filter buttons 44 px | pass |
| WA-W92 Members: search 44 px (16 px text), filter buttons 44 px | pass |
| WA-W93 Announcement dialog: Publish at and Expires at stacked; at 390 x 600 Cancel and Publish stay at the bottom while the form scrolls; "Pin to the top" is a labelled switch that toggles | pass |

### UX round

| Check | Result |
|-------|--------|
| WA-W94 "Skip to content" is the first Tab stop (dashboard and Members, owner and staff, 1440, 768 and 390 px) and moves focus to `main` | pass |
| WA-W95 `/nope`: "Page not found" with Go to sign-in (404); `/dashboard/nope` and `/dashboard/a/b/c`: "Page not found" inside the shell; signed out, `/dashboard/nope` goes to sign-in | pass |
| WA-W96 Owner cards link to Check-ins, Check-ins?days=1, Renewals 7 days and Members; staff the same without Check-ins today (owner-only card); the chart has no Tab stop. Staff plain cards for pages they can't open: not reachable with the default roles | pass |
| WA-W97 "3:30 PM", "Under 1 min", "22 min", "1 h 5 min" on Check-ins and the dashboard | pass |
| WA-W98 Nobody in: "In the gym now (0) / No one is in right now." on one line (82 px); the header has Check in member | pass |
| WA-W39 Plans is a table (grid list with column headers); create (one on a double click; Type required), edit name and price (₱475.50), Deactivate asks first and Escape cancels, then Inactive; staff have no actions | pass |
| WA-W99 Announcements: counts on every filter ("All · 4", "Published · 2", "Scheduled · 1", "Draft · 0", "Expired · 1", "Archived · 0"); one-line schedule "Publishes Dec 23, 10:00 PM · Ends Dec 25"; an announcement past its expiry moved to Expired once the publisher job ran | pass |
| WA-W100 Chat: Join requests "3 requests", Reports "3 messages"; at 390 px the channel list and the conversation are separate views with a "Channels" back link | pass |
| WA-W101 Leaderboard lifts: a row click toggles; "2 unsaved changes" bar sticks to the bottom; Discard restores and the bar goes; nothing saved | pass |
| WA-W102 Settings: the four section links jump to their sections; Save profile doesn't save an unsaved Branding colour | pass |
| WA-W103 Phone and Facebook link set then cleared: saved as null, empty after reload; Remove logo + Save branding: null, "Upload logo" after reload (logo restored afterwards). 1440 and 390 px | pass |
| WA-W104 Opening hours: Monday 23:00–05:00, Wednesday 10:00–10:00 and Friday 18:00–09:00 name all three days inline and in "Check the hours for Monday, Wednesday, and Friday."; an empty Tuesday closing time says "Tuesday: Enter an opening and a closing time."; nothing saved; no sideways scroll at 390 px | pass |
| WA-W105 AI assistant: owner "40 questions left today", 39 after one question; staff "15 questions left today" | pass |
| WA-W106 Register member starts on "Monthly Plan · 30d · ₱1,500.00" with "Expires Jan 21, 2027" and no date field; "No plan" shows the date field | pass |
| WA-W107 Staff opening Settings, Billing or Staff land on the dashboard with "You don't have access to Settings. Ask your gym owner if you need it." once; gone after reload. A forged `?denied=` path shows nothing | pass |
| WA-W108 A 2 px progress bar at the top on link navigation (owner and staff) | pass |
| WA-W109 Sign-in: Tab goes Email, Password, Show password, Sign in; Enter and Space toggle the password | pass |

### Regression

| Check | Result |
|-------|--------|
| Sign in and sign out: owner and staff go to `/`, token cookies gone, `/dashboard` goes to sign-in | pass |
| WA-W17 Trainer: sign-in and every `/dashboard` URL (also `not-a-uuid` and an unknown page) go to "Trainers use the mobile app" | pass |
| WA-W110 Trainer sign out | fail (BUG-0173: no Sign out; "Back to login" leaves a session the API accepts) |
| WA-W24 Register (owner 1440, staff 390, click and double click): one member per email, member page opens, "Member registered, but the invite email could not be sent." | pass |
| WA-W30, WA-W31 Check in from the hub and the top-bar dialog; staff check out four members at 390 px | pass |
| WA-W32 Suspend and Reactivate (owner and staff) | pass |
| WA-W44 Announcements create (double click: one saved, scheduled and published now) and edit title, owner and staff | pass |
| WA-W53 Invite staff (one on a double click, Invite pending), then Cancel invite after confirming; row gone, DB CANCELLED | pass |
| WA-W08 Billing loads with the Growth plan and the open invoice | pass |
| WA-W19 Another gym: renewals-due 403, its member 404 and its renewals 404, check-ins by its member empty, ⌘K search for its name empty; nothing from another gym seen on any page | pass |

### Admin console

| Check | Result |
|-------|--------|
| WA-A38 Footers after the kit change: Gyms "4 gyms", Invoices "5 invoices", Users "1–20 of 73 users" and "21–40 of 73 users"; Next and Previous work, twice | pass |
| WA-A39 ⌘K and Ctrl+K open the palette, "pay" lists Payments, Enter opens it, Escape closes an empty palette | pass |
| WA-A40 Escape with text typed in the palette | fail (BUG-0172, same kit component) |

## Bugs filed (Run 3)

| Id | Severity | Title |
|----|----------|-------|
| BUG-0171 | low | Out-of-range page: Renewals Due says "Nobody is due" and Members "No members yet", with a footer like "2451–29 of 29" |
| BUG-0172 | low | ⌘K: Escape with text typed only clears the search; a second Escape is needed to close the palette |
| BUG-0173 | medium | Trainer signed in on the web can't sign out: "Back to login" keeps a working session |
| BUG-0174 | medium | Member hub: after Remove member, the page sometimes stays on the removed member, still shown as Active |

## Not tested, and why (Run 3)

- **Smoke suite:** not run here (13/13 on this code before the run).
- **Staff without `members.details` / roles without `members.view`:** no web role lacks them, and changing role
  permissions would change the fixtures. The API refusals are covered (WA-W77, WA-W81).
- **Hub error states:** need a failing API.
- **Dashboard plain cards for staff:** default staff can open every linked page.

## Notes (Run 3)

- Reactivate has no confirmation (only Suspend and Remove do). Not filed: it's the safe direction, and the code chooses it.
- The first "14 days" click after "7 days" once didn't apply on the first page load (dev compile); 18 later switches at
  300–1500 ms gaps all applied. Not filed.
- Two contexts started from the same stored session rotate the refresh token, and the second one is signed out
  (WA-W70's intended behaviour). Scripts now save the session after each context.
- The coordinator relayed API requests from the admin UI agent (separate rate-limit codes and `Retry-After`, BUG-0160
  plan limits, stable invite codes). They are code changes, outside this QA agent's scope, so none were made.
- No secrets were printed. Scripts and screenshots are in `.qa-output/web/r4/`, `.qa-output/web/shots/r4-*` and
  `.qa-output/admin/30-r4.ts`, `31-next.ts` (gitignored).

## Run 4: re-test of BUG-0171 to BUG-0174 and a quick regression

- **Build:** `integ/beta-round@1897ca0`. API 9001, portal 9002 and admin console 9003 already running from this
  checkout; nothing restarted or built. The smoke suite was not run (13/13 on this code before the run).
- **Browser and widths:** Chromium (Playwright 1.65), 1440 x 900 and 390 x 844.
- **Who:** `qa-web-portal` agent. Owner and staff signed in through the real form; trainer, member and older-session
  tokens came from API sign-ins inside `db/qa/with-fixture-env.sh`.
- **Test data:** 30 QA members due for renewal ("QA R5 Due 01" to "30", `qa+r5due…@example.com`; 27 ending in 3 to 5
  days, 3 expired 3 days ago, set in the database), 28 check-ins of them (checked in and out through the API), two
  join requests and two reported messages ("QA R5 Approval 1/2", "QA R5 report me 1/2"), 15 members removed through
  the hub plus 8 for the failure cases (`qa+r5rm…@example.com`), two registered members, one renewal each by owner
  and staff, plan "QA R5 Plan" and two "QA R5 Ann" announcements. All removed at the end (members through the API,
  join requests declined, reports removed, then the channels, announcements and the plan deleted from the local
  database). DEVGYM is back to 26 active members; the fixtures weren't changed.
- **AI:** not used.

### Bug re-tests (each case at least twice)

| Bug | Check | Result |
|-----|-------|--------|
| BUG-0171 | Renewals `?page=99` and `?page=10001` open `?page=2` "26–30 of 30 memberships"; `?range=EXPIRED&page=2` opens `?range=EXPIRED` "3 memberships"; Members `?page=99` opens `?page=3` "51–56 of 56 members"; Check-ins `?page=999&days=7` opens page 2 "26–28 of 28 check-ins" (with 3 check-ins, the one page "3 check-ins"); chat Join requests and Reports `?page=50` open `?page=1` "2 requests" / "2 messages". Owner 1440, staff 390 | pass |
| BUG-0171 | `page=0`, `-1`, `abc` and `2.5` show page 1 on all five lists | pass |
| BUG-0172 | ⌘K opened with Enter on the search button, "Zed Pl" typed, one Escape: the palette closes and focus is back on the button. 1440 and 390 px, twice each | pass |
| BUG-0173 | Trainer web sign-in: "Trainers use the mobile app" with Back to login, no `access_token`, `refresh_token` or `session_user` cookie, the refresh token from that sign-in revoked in the DB; `/dashboard` then goes to `/`. Twice | pass |
| BUG-0173 | Member web sign-in: "Members use the mobile app", the same. Twice | pass |
| BUG-0173 | Older session (trainer and member cookies set by hand): `/dashboard` opens the not-staff page with Sign out; after it the three cookies are gone, `/auth/refresh` with the old token answers 401, and the page is `/DEVGYM/login`. Twice each | pass |
| BUG-0174 | 15 of 15 removals (8 at 1440, 7 at 390; each set starts in a fresh browser, the second after Suspend and Reactivate): "Member removed.", Members opens, the row is gone, Back doesn't return to the removed member, its URL shows "Member not found". One cold first action took 13 s and still landed | pass |
| BUG-0174 | A member removed behind the page: Remove stays on the member with "Member not found (Ref: …)"; staff replaying the remove server action get "Missing permission: members.delete (Ref: …)" and the member is kept (staff menu has only Suspend; the API answers staff 403). Twice each | pass |

### Regression

| Check | Result |
|-------|--------|
| Sign in and sign out, owner and staff: Sign out leaves no token cookie and `/dashboard` goes to `/` (twice) | pass (one owner Sign out took over 2.5 s on the dev server) |
| WA-W24 Register: owner 1440 and staff 390, double click, one member each, member page opens, "Member registered, but the invite email could not be sent." | pass |
| WA-W30, WA-W31 Check in from the hub ("In the gym since …"), check out from the Check-ins ⋮ menu, owner and staff | pass |
| WA-W74 Renew from a Due row: "Monthly Plan · 30d · ₱1,500.00" and 1500.00 pre-filled, Confirm renewal on a double click saves one renewal (owner and staff) | pass |
| WA-W86 ⌘K "QA R5 Due 0": 8 results, Enter opens the member (owner and staff) | pass |
| WA-W39 Plans: owner creates "QA R5 Plan" on a double click (one row), deactivates after confirming; staff have no actions | pass |
| WA-W44 Announcement published (owner and staff) | pass |
| WA-W82 Member hub Suspend and Reactivate (in the BUG-0174 runs) | pass |

### New check

| Check | Result |
|-------|--------|
| WA-W112 Sign-in submitted before the page's JavaScript runs (JavaScript off, or Enter as soon as the fields show): the form submits as a GET and the email and password land in the URL (`/DEVGYM/login?email=…&password=…`). 4 of 4 with dummy values. The admin console's sign-in posts (not affected) | fail (BUG-0179) |

## Bugs (Run 4)

Fixed and closed on the board (`fixedIn: integ/beta-round@1897ca0`): BUG-0171, BUG-0172, BUG-0173, BUG-0174.

Filed:

| Id | Severity | Title |
|----|----------|-------|
| BUG-0179 | high | Web sign-in submitted before the page's JS loads puts the email and password in the URL |

## Not tested, and why (Run 4)

- **Smoke suite:** not run (13/13 on this code).
- **Chat queues with more than one page:** 26 join requests or reports would need 26 channels; the redirect was
  checked with one page (`?page=50` to `?page=1`).

## Notes (Run 4)

- **A fixture password was printed once.** The first trainer sign-in of this run filled the form before the page had
  hydrated (BUG-0179), the browser put the email and password in the URL, and the script printed the URL. Only the
  local dev fixture trainer's password, in the agent's own tool output; it wasn't written to the repo, the board or a
  screenshot. Scripts now wait for the page to load and mask `email=` and `password=` in any URL they print.
- After one Escape the palette sometimes keeps the typed text for the next open and sometimes doesn't (5 of 8 kept
  it). Not filed.
- The dev server was slow (9 s for the sign-in page at times), so scripts used long timeouts. Two contexts started
  from the same stored session signed each other out (refresh rotation); scripts now save the session after each one.
- Scripts and screenshots: `.qa-output/web/r5/`, `.qa-output/web/shots/r5-*` (gitignored).
