# Membership dates: web portal, API and admin console run — 2026-12-23

## Run 1: verify the membership-date fix (BUG-0195, BUG-0197)

- **Build:** `fix/membership-dates@a1cbca6` for everything live: the API on 9031 was started at 19:39 Manila from this
  commit, with `TZ=UTC` as in production; the portal on 9032 and the admin console on 9033 run the same worktree. Two
  commits landed during the run (`6ae802f`, `0e81371`: gym timezones must be valid zone names, the job skips a zone
  Postgres can't read). The running API doesn't have them; only the integration spec ran at `0e81371`. Nothing was
  restarted or built, and the e2e suite was not run.
- **When:** 19:40 to 21:10 Manila (11:40 to 13:10 UTC), so the Manila and UTC dates were the same (2026-12-23)
  for the whole run.
- **Browser and widths:** Chromium (Playwright), 1440 x 900.
- **Who:** `qa-web-portal` agent.
- **Roles:** owner (`manager@devgym.com`) and staff (`staff@devgym.com`) in the portal and the API; four QA members
  through the API; the QA admin in the console.
- **Method:** API calls through `db/qa/with-fixture-env.sh` (tokens are only held in memory) and Playwright scripts in
  `.qa-output/web/md/`. Member states were set directly in the local database (`gym_members.status` and
  `expiry_date` of QA members only). Each check ran twice unless noted.
- **Test data:** four DEVGYM members registered through the API or the portal, `qa+md-A-…`, `qa+md-B-…`,
  `qa+md-reg1-…` and `qa+md-reg2-…@example.com` ("QA Dates A/B/Reg1/Reg2"). A and B got a random password in the
  database so they could sign in (never printed). Two chat posts on the expiry day, deleted from the database straight
  away; QA check-ins and 12 renewals, removed with the members. The QA admin was created with `admin-qa.ts create`
  and deleted at the end (through the wrapper).
- **Clean-up:** the four members removed with `DELETE /gyms/:gymId/members/:memberId` as the owner (200 each); no
  `qa+md-%` user, member, renewal, message or orphaned check-in left. Fixture accounts unchanged (all active; the
  fixture member still ACTIVE to 2027-11-26). The local password and session files in `.qa-output/web/md/` were deleted.
- **AI:** one member AI coach call (refused before any cost, no `ai_usage_log` row). No assistant requests.

### 1. BUG-0195: ACTIVE in the database, expiry date yesterday (Manila)

| Check | Result |
|-------|--------|
| `GET /gyms/:gymId/members/me` as the member says `EXPIRED` | pass (2 of 2) |
| Member self check-in (`APP_SELF_CHECKIN`) refused | pass, 403 `MEMBERSHIP_EXPIRED` (2 of 2) |
| Staff check-in through the API (`MANUAL_STAFF`) refused | pass, 403 `MEMBERSHIP_EXPIRED` (2 of 2) |
| Staff check-in in the portal (Check-ins, Check in member) refused | pass, "Membership has expired." in the dialog and a toast (2 of 2); the row's pill says Active (BUG-0200) |
| Member AI coach refused before any cost | pass, 403 `MEMBERSHIP_NOT_ACTIVE`, no usage row (1 call, by the run's limit) |
| Chat post in the default conversation refused | pass, 403 `MEMBERSHIP_NOT_ACTIVE` (2 of 2) |
| PR submission, by the member and by staff for the member (random exercise id, so nothing is created) | pass, 403 `MEMBER_NOT_ACTIVE` both (2 of 2) |
| Staff member detail (`GET /members/:memberId`) says `EXPIRED` | pass (2 of 2) |
| Portal member page: Expired, Renew is the primary action, no Check in | pass (2 of 2) |
| Reactivate (member page ⋮) says to renew instead | pass, "Membership has expired. Renew it to reactivate the member" (409 `MEMBERSHIP_EXPIRED`), status unchanged (2 of 2) |
| Dashboard "Expiring in 7 days" card counts the member as already expired | pass, "1 already expired", matching the database (2 of 2) |
| Renewals Due, Expired filter, lists the member as expired | pass, "Expired yesterday · Dec 22, 2026" (2 of 2) |
| Members list status | fail (BUG-0200): the row says Active, filter Active lists the member and Expired finds nobody. A documented deferral in `docs/progress/2026-12-23-design.md` |

### 2. The expiry day itself (expiry date today, ACTIVE)

| Check | Result |
|-------|--------|
| `members/me` says `ACTIVE` | pass (2 of 2) |
| Self check-in and staff check-in through the API, each checked out after | pass, 201 and 200 (2 of 2) |
| Chat post | pass, 201 (2 of 2; messages deleted) |
| Portal member page Active with Check in; Check in, then Check out from Check-ins (row ⋮) | pass (3 runs; "is checked in." and "checked out." toasts, no open check-in left) |

### 3. Renew

| Check | Result |
|-------|--------|
| Stored EXPIRED (expiry 20 days ago), API | pass: 2026-12-23 + 30 = 2027-01-22 (2 of 2) |
| ACTIVE but past its expiry (yesterday), API | pass: from today, 2027-01-22 (2 of 2) |
| Expired member from the portal (A after the job flipped it; B ACTIVE with yesterday's expiry) | pass: 2027-01-22 both; the Amount paid fills from the plan (1500.00); the page turns Active with Check in |
| Active member, expiry today + 10, API | pass: extends from the expiry, 2027-01-02 → 2027-02-01 (2 of 2) |
| Active member whose expiry is today, API | pass: 2026-12-23 → 2027-01-22 (2 of 2) |
| Active member, again from the result, API and portal | pass: 2027-01-22 → 2027-02-21 (API and portal) |

### 4. Register

| Check | Result |
|-------|--------|
| Register with the Monthly Plan through the API (A, B) and the portal (Reg1, Reg2): expiry today + 30 | pass, 2027-01-22 (4 of 4); the portal's preview says "Expires Jan 22, 2027" |
| A past expiry (yesterday, Manila) is refused | pass: the portal says "Expiry date cannot be in the past", the API answers 422 `INVALID_EXPIRY_DATE`, nobody created (2 of 2 each) |

### 5. The expiry job

| Check | Result |
|-------|--------|
| The case 1 member (ACTIVE, expiry yesterday) is flipped to EXPIRED by the hourly job | pass: `EXPIRED`, `updated_at` 12:05:00 UTC; one row changed in that run, and no ACTIVE row past its gym's date was left |
| Second run at 13:05: Reg2 (ACTIVE, expiry yesterday) flips; Reg1 (ACTIVE, expiry today) stays ACTIVE | pass: Reg2 `EXPIRED` at 13:05:00 UTC, Reg1 untouched; one row changed in that run |

### 6. BUG-0197: the server's timezone

| Check | Result |
|-------|--------|
| Live check between 00:00 and 08:00 Manila | not tested (the run was at 19:40–21:10 Manila, when the UTC and Manila dates are the same) |
| `membership-dates.int-spec.ts` (fake clock at 03:00 Manila the day after the expiry date) | pass, 7 of 7, at `0e81371`, run twice: `pnpm --filter @gym-saas/api test:int -- membership-dates` (the config ran all 18 suites, 172/172) and again with `TZ=UTC` (172/172) |

### 7. Regression

| Check | Result |
|-------|--------|
| Check in and check out an active member (API and portal) | pass (cases 2 and 3) |
| Members list: 30 members, filters Active (1–25 of 30), Expired and Suspended (none), search "QA Dates" (4) | pass (2 of 2), apart from BUG-0200 |
| Renewals Due and History tabs: Due lists the expired member; History shows the QA renewals newest first with plan, amount and new expiry; `?tab=history` | pass (2 of 2) |
| Dashboard cards: In the gym now 0, Check-ins today 13 (+13 vs yesterday), Expiring in 7 days 0 / 1 already expired, Members 30, the 7-day chart; all match the database; no 5xx or page errors | pass (2 of 2) |
| Admin console: sign-in with password and TOTP (twice, the second with the next code), Overview "Check-ins Today 13" matches the database's Manila day | pass (2 of 2; the Manila and UTC days were the same, so this doesn't tell the two apart) |

### Bugs

- **BUG-0195** fixed (`fix/membership-dates@a1cbca6`); mobile screens weren't part of this run.
- **BUG-0197** fixed (`fix/membership-dates@0e81371`), by the integration spec; the live window wasn't reachable.
- **BUG-0200** (low, new): the members list and the Check in member dialog show the stored status (Active) for a
  membership past its expiry date until the job runs.

### Notes

- `GET members/renewals-due` returns `status: "ACTIVE"` for the expired row, and the portal still shows "Expired
  yesterday" from the date. Mentioned in BUG-0200.
- Refusals in the portal end with "(Ref: …)", the request id, as before.
