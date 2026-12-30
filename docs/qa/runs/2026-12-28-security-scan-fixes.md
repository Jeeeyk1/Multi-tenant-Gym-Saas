# Security scan fixes re-test — 2026-12-28

## Run 1: slices A and B of the beta-gate scan follow-up, and web regression

- **Build:** `sec/scan-round@e98219f4` (merge of `sec/scan-a` and `sec/scan-b`, not pushed). API on 9031
  (`TZ=UTC`, `node dist/main.js` from the `scan-stage` worktree), web portal on 9032, admin console on 9033, local
  shared database.
- **Browser:** Chromium (Playwright 1.65.2), 1440 px; the gym-code login also at 390 px.
- **Who:** `qa-web-portal` agent, 2026-12-28 from 23:35 to 00:30 local time.
- **Smoke suite:** not run (the prompt said not to run e2e).

### Setup

- Fixture sign-ins came from `db/qa/with-fixture-env.sh`; the QA admin from `db/qa/admin-qa.ts create`, with codes
  from `db/qa/totp.ts`. No password, token, code or TOTP secret was printed, logged or written to a file in the repo.
  The gym's check-in QR token was read from the database inside the script and never printed.
- Throwaway members (`qa+scan-<tag>-<random>@example.com`, "QA Scan …") were created directly in the database
  with a random password, kept in a mode-600 file in the session scratchpad and deleted at the end.
- API checks used small `fetch` scripts, and web checks used Playwright scripts, all in `.qa-output/web/`
  (gitignored). Each check ran twice.
- AI: no paid AI calls. The member's own `POST …/ai/workout-suggestion` wasn't called; the three member-only GETs
  were.

### Results

| # | Check | Result |
|---|-------|--------|
| 1 | `GET …/members/:memberId/food-logs`, `…/ai/usage`, `…/ai/meal-plan` and `POST …/ai/workout-suggestion` with owner and staff tokens: 403 `MEMBER_ACCESS_DENIED`, for a QA member and the fixture member. The member's own token gets 200 on the three GETs; a member asking for another member's food logs gets 403 | pass |
| 2 | Remove member from the web hub (owner), QA member with a chat message and a check-in: redirect to Members with "Member removed."; gone from the list and search; message `isDeleted: true`, `content: null`, sender "Deleted member"; the check-in row stays and the gym's count is unchanged; the old access token gets 401 `SESSION_ENDED`, refresh 401, sign-in 401; re-inviting the same email gets 201; a second removal gets 409 `MEMBER_DELETED` | pass, with copy issues (BUG-0262, BUG-0263) |
| 3 | Suspend and reactivate from the web hub (staff): toasts, status in the database, badge on the page; again via the API: 409 `ALREADY_SUSPENDED` / `ALREADY_ACTIVE`; suspend or reactivate a deleted member: 409 `MEMBER_DELETED` | pass |
| 4 | Malformed ids (`not-a-uuid`, `123`, `1'or'1`) on the API: members (detail, qr, suspend, reactivate, delete, weight logs, profile, renew, renewals), conversations and messages, badges, leaderboard, check-out, plans and announcements give 400 `INVALID_ID`; never 500. Web `/dashboard/members/<garbage>` shows "This member doesn't exist…"; chat, leaderboard and badges pages with garbage query values render normally | pass for the routes in scope; chat channels, chat reports and workout sessions give 400 with no code (BUG-0264) |
| 5 | Gym logo upload in web Settings (128 px PNG): "Branding saved.", new Cloudinary URL serves the image, sidebar shows it; the original file was uploaded back and `gym_profile.logo_url` set back to the original URL (that URL still serves the original bytes). Bulk invite CSV (2 ready, 1 invalid): preview right, "2 members added"; the same file again shows both as Exists | pass; files over 1 MB fail (BUG-0261) |
| 6 | Forgot-password, 4 requests in a minute for one QA email (two emails): all 204 in under 20 ms; requests 1 to 3 each make a reset token and log the email attempt with a masked address (`q***@e***.com`); the 4th makes no token and logs "over the hourly limit" with a hashed account id. Unknown email (two casings): the same 204 | pass |
| 7 | Sign-in throttle over IPv4 (`127.0.0.1`, unknown QA emails): attempts 1 to 10 get 401 `INVALID_CREDENTIALS`, the 11th and 12th get 429 with no code | pass |
| 8 | `GET /gyms/DEVGYM` returns only `name`, `code`, `logoUrl`, `primaryColor`, `secondaryColor`; unknown code 404 `GYM_NOT_FOUND`; the 31st request in a minute gets 429. Web: code `devgym` on `/` goes to `/DEVGYM/login` showing "for Dev Gym" at 1440 and 390 px | pass |
| 9a | Audit log: after QA gym create, two status changes (SUSPENDED, ACTIVE) twice, two trial extends, and two plan create, update and delete cycles, `GET /admin/audit-log` lists each with the QA admin's id, IP and request id; no email, owner name or gym name. Filter by gym gives 5; bad `targetId`, `targetType` or `limit=101` give 400; no token 401 | pass; plan names are stored and `ORG` doesn't match the doc's `ORGANIZATION` (BUG-0265) |
| 9b | Admin sign-out: via the API, the old token gets 401 on stats, audit log and logout; via the console (Sign out), the cookie is cleared, the old cookie token gets 401, and Back stays on sign-in | pass |
| 9c | `UPDATE`, `DELETE` and `TRUNCATE` on `admin_audit_log` in the local database (each in a rolled-back transaction): all refused with "admin_audit_log is append-only"; row count unchanged | pass |
| 10 | QR self check-in (API): no or empty token 403 `MISSING_QR_TOKEN`; wrong, upper-cased, member QR or another gym's token 403 `INVALID_QR_TOKEN`; the gym's token 201 (`QR_SELF_SCAN`), again while in 409 `ALREADY_CHECKED_IN`, then check-out 200. `APP_SELF_CHECKIN`, `MANUAL_STAFF` and `QR_STAFF_SCAN` still give 201 and check out | pass |
| 11 | Workouts: `endedAt` 10 min or 1 h ahead, or tomorrow: 422 `WORKOUT_IN_FUTURE`; started 31 days ago: 422 `WORKOUT_TOO_OLD`; 3 min ahead (skew) and a normal session: 201 with `progress`; a retry with the same `clientSessionId` returns the same session; `workoutType` of 51 characters: 400 | pass |
| 12 | Web regression: owner and staff sign-in and sign-out (`/dashboard` afterwards goes to `/`); staff sent to the dashboard from Staff, Billing and Settings; register a member with a plan (owner and staff); member hub; check in from the hub and check out from Check-ins; renew (+30 days); plan create, edit and deactivate; announcement create and archive; staff invite and cancel | pass |

### Bugs filed

- **BUG-0261** (medium): web uploads over 1 MB fail. The logo says "Could not save branding. Check your
  connection…", and bulk invite stays on "Reading file…". Both screens say 5 MB. Cause: the Next.js Server Actions
  1 MB body limit ("Body exceeded 1 MB limit" in the web log).
- **BUG-0262** (low): the Remove member dialog says check-in history and renewals are permanently deleted, but they
  are kept.
- **BUG-0263** (low): a member removed by staff shows as "This member deleted their account" on the hub and in the
  409 `MEMBER_DELETED` message.
- **BUG-0264** (low): chat channel, chat report and workout session routes answer a malformed id with 400 and no code
  ("Validation failed (uuid is expected)"); chat blocks give 422 `INVALID_USER_ID`.
- **BUG-0265** (low, admin console): audit entries for plans hold the plan name, and `targetType` takes `ORG` where the
  doc says `ORGANIZATION`.

### Notes

- DEVGYM and ONEFITNESS have no `checkin_qr_token` (seeded before tokens existed, with no backfill), so a QR self scan
  can never succeed there. The 201 case was tested in a QA gym made through the admin API, which gets a token. No
  client sends `QR_SELF_SCAN` today, so nothing is filed.
- The local email provider refuses `example.com`, so invite and reset emails fail to send (expected locally). The
  portal says so ("Member registered, but the invite email could not be sent.").
- `POST …/members/<garbage>/renew` with an empty body gives `VALIDATION_FAILED` for the body before the id is
  checked; with a valid body it gives `INVALID_ID`.
- `/dashboard/members/<garbage>` renders the not-found page with HTTP 200 (Next.js dev streaming).
- Audit entries made by the QA admin during this run stay in `admin_audit_log` (append-only by design).

### Clean-up

- Deleted in one transaction: 12 QA users and 9 memberships (including the 2 removed, anonymised members and the
  2 re-invited ones), their 10 check-ins, 2 renewals and 2 chat messages; 2 cancelled staff invitations; 2 QA plans
  and 2 announcements in DEVGYM; the QA gym `QASCAN362` with its organization, owner and subscription. The admin-API
  QA plans were already deleted through the API. QA workout sessions went with the QA member. No fixture account
  was changed.
- DEVGYM's logo URL is the original; the original file was uploaded back to its Cloudinary id.
- `pnpm exec tsx db/qa/admin-qa.ts delete` removed the QA admin and `db/qa/.admin-qa.env`. The scratchpad file with
  the throwaway passwords was deleted.

## Run 2: re-check of the scan fixes and the member-only fitness data

- **Build:** `sec/scan-round@848eb1de` (not pushed). API on 9031 (`TZ=UTC`, restarted on this build), web portal on
  9032, admin console on 9033, local shared database.
- **Browser:** Chromium (Playwright), 1440 px; the gym-code login also at 390 px.
- **Who:** `qa-web-portal` agent, 2026-12-30.
- **Smoke suite and integration suite:** not run (the prompt said not to).

### Setup

- Fixture sign-ins came from `db/qa/with-fixture-env.sh`. The QA admin came from `db/qa/admin-qa.ts create`, with
  codes from `db/qa/totp.ts`. No password, token, code or TOTP secret was printed, logged or written to the repo.
- Three throwaway members (`qa+scan-<tag>-<random>@example.com`, "QA Scan rm/a/exp") were created directly in the
  database with random passwords. The passwords were kept in a mode-600 file in the session scratchpad.
- API checks used `fetch` scripts and web and admin checks used Playwright scripts, all in `.qa-output/web/`
  (gitignored). Each check ran twice.
- AI: no paid AI calls. The AI coach and food-log routes were only called with a malformed id.

### Results

| # | Check | Result |
|---|-------|--------|
| 1 | BUG-0262: the web Remove member dialog (owner), opened twice, says it removes the member and deletes their profile, health, progress and chat data, and keeps payments and check-ins without their name. Remove: redirect to Members with "Member removed." | pass |
| 2 | BUG-0263: the removed member's page says "This member was removed or deleted their account" (the old copy is gone). Remove (owner), suspend and reactivate (staff) give 409 `MEMBER_DELETED` "This member was removed or deleted their account". The member's check-ins (1) and the gym's (79) didn't change through removal and the 409s | pass |
| 3 | BUG-0264: `PATCH …/channels/not-a-uuid`, `POST …/channels/join-requests/not-a-uuid/approve`, `POST …/chat/reports/not-a-uuid/dismiss`, `POST …/chat/messages/not-a-uuid/report`, `DELETE …/chat/blocks/not-a-uuid` (owner); `GET …/workout-sessions/not-a-uuid`, `GET`/`DELETE …/ai/coach/conversations/not-a-uuid`, `PATCH`/`DELETE …/food-logs/not-a-uuid` (member, own id): all 400 `INVALID_ID` | pass |
| 4 | BUG-0265: two create, edit and delete cycles of a QA plan in the admin console. The `PLAN_CREATED`/`PLAN_UPDATED`/`PLAN_DELETED` entries hold prices, limits, flags and sort order with no plan name (none in the last 20 entries). `?targetType=ORGANIZATION` gives 200 | pass; `changedFields` lists unchanged fields (BUG-0269) |
| 5a | `GET`/`PATCH …/members/:id/profile` and `GET`/`POST …/weight-logs` with owner and staff tokens, on a QA member and on the fixture member: 403 `MEMBER_ACCESS_DENIED` on all 16 | pass |
| 5b | The QA member's own token on their own id: profile `GET` 200, `PATCH` 200 (`heightCm` saved), weight logs `GET` 200, `POST` 201. Their token on another member's weight logs: 403. The QA weigh-ins were deleted; the fixture member's weight rows didn't change | pass |
| 5c | Web member hub (owner and staff, two members): contact (email, phone), plan and expiry, renewal history with the amount, and recent visits all show | pass |
| 6 | `APP_SELF_CHECKIN` with no QR token: 201 with method `APP_SELF_CHECKIN`. A second one while checked in gives 409 `ALREADY_CHECKED_IN`. Check-out 200, and no open check-in is left | pass |
| 7a | Web: owner and staff sign-in and sign-out (`/dashboard` afterwards goes to `/`); staff sent to the dashboard from Staff, Billing and Settings; gym code at 1440 and 390 px | pass |
| 7b | Web: register a member with a plan (owner and staff), the member hub, check in from the hub, check out from Check-ins, renew (+30 days, renewal shown); plan create, edit and deactivate; announcement create and archive; staff invite and cancel (`CANCELLED`) | pass |
| 7c | Admin console: sign-in with MFA (two sign-ins), the gyms list shows Dev Gym, and the audit log via the API with the console's token | pass |
| 7d | API: a QA member with expiry set to yesterday can still list channels and read history (200), but posting a message gives 403 `MEMBERSHIP_NOT_ACTIVE`, and nothing is saved | pass |

### Bugs filed

- **BUG-0269** (low, admin console): plan update audit entries list every field the console sends in
  `changedFields` (features, isActive, isPopular, name, priceMonthly, sortOrder), not only the fields that changed.
  `update-plan.use-case.ts` records `Object.keys(input)`.

### Board updates

- BUG-0262, BUG-0263, BUG-0264 and BUG-0265: `fixed`, `fixedIn: sec/scan-round@848eb1de`, with a re-test note.

### Notes

- The first web sign-in after the restart, and one 390 px sign-out, timed out in the script while Next.js dev
  compiled the pages. Both passed on re-run, so these were script timing, not app bugs.
- The staff weigh-in path is gone by design (fitness data is member-only), so a staff `POST …/weight-logs` gets 403.

### Clean-up

- Deleted in one transaction: 5 QA users and their memberships (the removed `rm` member and the expired `exp` one
  included), 5 check-ins, 2 renewals, 1 chat message, their profile, privacy and session rows; 2 QA plans and
  2 announcements in DEVGYM; 2 cancelled staff invitations. The admin console QA plans were deleted through the
  console. No fixture account was changed.
- `pnpm exec tsx db/qa/admin-qa.ts delete` removed the QA admin and `db/qa/.admin-qa.env`. The scratchpad password
  file was deleted.
