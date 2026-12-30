# Web portal and admin console — test catalogue

Smoke checks for the web staff portal (`apps/web`) and the admin console (`apps/admin`), one pass through each
main flow. How each check is tested: **pw** means a Playwright spec in `e2e/tests/` (runs in CI, job
"E2E smoke (web + admin)"); **explore** means a manual
exploration run with Playwright scripts by the `qa-web-portal` agent. How to run them: [`docs/03-engineering/e2e-testing.md`](../03-engineering/e2e-testing.md).

Latest results: WA-W135 to WA-W145 and WA-A57 to WA-A59 from `sec/scan-round@e98219f4` (Run 1 in `runs/2026-12-28-security-scan-fixes.md`). WA-W129 and WA-W131 to WA-W134 from `fix/expired-member-access@7036a48e` (Run 1 in `runs/2026-12-23-web-portal.md`). WA-W122 to WA-W128, WA-W130 and WA-A56 from `fix/membership-dates@a1cbca6` (Run 1 in `runs/2026-12-23-membership-dates.md`; the integration spec for WA-W128 at `@0e81371`). WA-W113 to WA-W121 and WA-A52 to WA-A55 from `sec/hardening-round@fb9e201` (Run 1) and `sec/hardening-round@a11c781` (Run 2; WA-W115, WA-W116, WA-W118 to WA-W121, WA-A55) in `runs/2026-12-23-security-round.md`. **pw** checks from `fix/web-portal-round@ad99905` (Run 1 in `runs/2026-12-22-web-portal.md`;
first run `runs/2026-12-10-web-admin.md`); the suite passed 13/13 on `integ/beta-round@667c4c4` before Run 3, so
WA-W02 to WA-W04 pass with the label fix (BUG-0152). **explore** checks (exploration per role by the `qa-web-portal`
agent): WA-W78, WA-W82, WA-W110 to WA-W112 and the regression rows WA-W24, WA-W30, WA-W31, WA-W39, WA-W44, WA-W74 and
WA-W86 from `integ/beta-round@1897ca0` (Run 4 in `runs/2026-12-22-web-portal.md`); the rest of WA-W72 to WA-W111 and
WA-W08, WA-W17, WA-W19, WA-W32, WA-W53 from `integ/beta-round@667c4c4` (Run 3, same file); the rest from
`fix/web-portal-round@9c367e8` (Run 2, same file), `fix/web-portal-round@ad99905` (Run 1) or `ux/web-review@76993c2`
(`runs/2026-12-15-web-portal.md`). Admin console **explore** checks WA-A10, WA-A18, WA-A26, WA-A33, WA-A40 and WA-A47 to WA-A49 from
`integ/beta-round@1897ca0` (Run 3 in `runs/2026-12-22-admin-console.md`); the rest of WA-A04 to WA-A37 and WA-A41 to
WA-A51 from `integ/beta-round@d4a4188` (Run 2; first run `integ/beta-round@d40083a`, Run 1), WA-A38 and WA-A39 from
`integ/beta-round@667c4c4` (Run 3 of the web portal file); the console has no dark theme, so dark mode isn't a check.

## Web portal

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| WA-W01 | Owner signs in with gym code, email and password; lands on the dashboard with Billing in the menu | pw `web/auth.setup.ts` | pass |
| WA-W02 | Owner registers a member with a plan; the member page opens and the member is in the list | pw `web/members.spec.ts` | pass (BUG-0152 fixed) |
| WA-W03 | Owner checks the new member in from the top bar; they show under In the gym now | pw `web/members.spec.ts` | pass |
| WA-W04 | Owner renews the membership; renewal history and the Renewals page show it | pw `web/members.spec.ts` | pass |
| WA-W05 | Owner invites a staff member; the row shows Invite pending | pw `web/staff.spec.ts` | pass |
| WA-W06 | Owner dismisses a reported chat message (it leaves the queue) | pw `web/chat-moderation.spec.ts` | pass |
| WA-W07 | Owner removes a reported chat message after confirming (it leaves the queue) | pw `web/chat-moderation.spec.ts` | pass |
| WA-W08 | Billing page loads with the plan and the open invoice | pw `web/billing.spec.ts` | pass |
| WA-W09 | Staff sign in; Billing, Staff and Settings are not in the menu and their URLs redirect to the dashboard | pw `web/staff-access.spec.ts` | pass |
| WA-W10 | Owner cancels a pending invite after confirming; the row leaves the list | pw `web/staff.spec.ts` | pass (2026-12-11) |
| WA-W11 | A staff invitation link with an unknown token says the link isn't valid | pw `web/staff.spec.ts` | pass (2026-12-11) |
| WA-W12 | A new person opens their invitation, sets a password, joins, and lands on the gym sign-in with "You've joined the team"; the same link then says Already accepted | manual (Playwright script) | pass (2026-12-11) |
| WA-W13 | Opening an invitation while signed in as another account is refused; Sign out returns to the invitation, which the invited existing account accepts without a password | manual (Playwright script) | pass (2026-12-11) |
| WA-W14 | An expired invitation link says so; the staff list shows the typed name with Invite expired, and Resend invite turns it back to Invite pending | manual (Playwright script) | pass (2026-12-11) |
| WA-W15 | Owner reaches every page; the menu has Billing, Staff and Settings | explore | pass |
| WA-W16 | Staff: Billing, Staff and Settings missing from the menu and their URLs go to the dashboard; other pages open | explore | pass |
| WA-W17 | Trainer: sign-in and every `/dashboard` URL go to "Trainers use the mobile app" | explore | pass |
| WA-W18 | The API refuses what staff and trainer can't do (owner-only and trainer-excluded endpoints) | explore | pass |
| WA-W19 | Another gym's members, member ids, plans and announcements are refused or "not found" for every role | explore | pass |
| WA-W20 | Staff don't see owner-only actions (plans, Remove member) | explore | pass (fixed) |
| WA-W21 | Register: empty form, bad email, duplicate email are refused with clear messages | explore | pass |
| WA-W22 | Register: a double click creates one member | explore | pass |
| WA-W23 | Register with the seeded plan | explore | pass (E2E-2 fixed) |
| WA-W24 | Register: a past expiry date is refused | explore | pass (fixed) |
| WA-W25 | Long or large inputs (member name, plan name and price, announcement title, links) give a clear message | explore | pass (BUG-0144 fixed: a plain message per field, no 500) |
| WA-W26 | Register: the phone must look like a phone number | explore | pass (fixed) |
| WA-W27 | Members list: status filters, search by email and number, no-match state, next page | explore | pass |
| WA-W28 | Members search with `%` or `_` matches only those characters | explore | pass (fixed) |
| WA-W29 | An unknown member id stays in the app with "not found" | explore | pass (fixed) |
| WA-W30 | Check in from the top bar; already checked in, expired and suspended members are refused | explore | pass |
| WA-W31 | Staff check a member out from In the gym now | explore | pass |
| WA-W32 | Suspend after confirming, then Reactivate | explore | pass |
| WA-W33 | Renew with a plan: one renewal on a double click, expiry + plan days, listed on Renewals | explore | pass |
| WA-W34 | Renew: a negative amount is refused | explore | pass |
| WA-W35 | Renew: Amount paid is filled from the chosen plan | explore | pass (fixed) |
| WA-W36 | Renew, invite and settings errors are plain language | explore | pass (fixed) |
| WA-W37 | Owner removes members (also with renewals and check-ins); staff are refused | explore | pass |
| WA-W38 | Plan form: empty, negative price, zero and fractional days are refused | explore | pass |
| WA-W39 | Plan: create (one on a double click), edit, deactivate after confirming | explore | pass |
| WA-W40 | Plan duration and price have upper limits | explore | pass (plain limit messages since BUG-0144) |
| WA-W41 | Prices are formatted (`₱1,500.00`) | explore | pass (fixed) |
| WA-W42 | Announcement: empty or whitespace refused; expiry before publish or in the past refused | explore | pass |
| WA-W43 | Announcement: staff post; scheduled shows Scheduled; archive after confirming | explore | pass |
| WA-W44 | Announcement edit keeps its publish and expiry times | explore | pass (fixed) |
| WA-W45 | Custom badge: owner creates one (one on a double click); staff have no New badge | explore | pass |
| WA-W46 | Award a custom badge from the member page (staff and owner) | explore | pass |
| WA-W47 | Leaderboard: enabling a lift shows it and adds a default ladder; ladder Save is off for an invalid order | explore | pass |
| WA-W48 | Leaderboard: switching a lift off removes it | explore | pass (fixed) |
| WA-W49 | "Staff can manage the leaderboard" off: staff lose Configure after a new sign-in and the API refuses; back on works | explore | pass |
| WA-W50 | Chat: send as owner and staff, whitespace can't be sent, delete after confirming | explore | pass |
| WA-W51 | Chat: create a channel, a duplicate name (any case) is refused, archive after confirming | explore | pass |
| WA-W52 | Reported messages: staff dismiss one and remove one | explore | pass |
| WA-W53 | Staff invite: pending, duplicate pending (any case), already on the team, resend, cancel | explore | pass |
| WA-W54 | Settings: gym profile saves; an invalid link is refused | explore | pass |
| WA-W55 | Settings: opening hours show the saved times and save unchanged | explore | pass (fixed) |
| WA-W56 | Assistant: owner question answered; staff revenue question declined | explore | pass |
| WA-W57 | Sidebar shows the signed-in name; the greeting has the first name | explore | pass (fixed) |
| WA-W58 | `/<unknown code>/login` says "Code not found" | explore | pass (fixed) |
| WA-W59 | Phone: the menu drawer takes focus and closes with Escape | explore | pass (fixed) |
| WA-W60 | Phone and keyboard: renew and check-in dialogs fit at 390 px, Tab stays inside, Escape closes | explore | pass |
| WA-W61 | An expired session refreshed by two requests at once stays signed in | explore | pass (BUG-0151 fixed) |
| WA-W62 | Announcement times don't move when edited with the browser in UTC+8 (scheduled and published now; DB `publish_at` and `expires_at` checked) | explore | pass |
| WA-W63 | Opening hours: a close time before the open time gives a plain message | explore | pass (BUG-0153 fixed) |
| WA-W64 | Members search: `_` and `%` find a member whose name or email contains them, and nothing else | explore | pass |
| WA-W65 | Members list footer reads correctly for a single result | explore | pass (BUG-0154 fixed) |
| WA-W66 | The signed-in name stays in the sidebar after an expired session is refreshed | explore | pass |
| WA-W67 | Too-long values reach the server action (maxlength removed): plan edit, plan description, announcement content, Instagram link and gym description each give a plain message, no 500 | explore | pass |
| WA-W68 | A value only the API refuses (email `qa+r3@localhost`) shows the generic "Some of the details are too long, too large or not valid" message | explore | pass |
| WA-W69 | A token rotated by a parallel request less than 30 s ago: 307 to the same URL with the cookies kept, the retry with the newer cookies loads; after 3 retries it signs out | explore | pass |
| WA-W70 | A rotated refresh token presented after 30 s signs out and revokes the person's refresh tokens; Sign out leaves the old refresh token refused | explore | pass |
| WA-W71 | Check-ins and both chat queues: one page reads "N items", more than one page shows a range (chat queues show no count on a single page) | explore | pass |
| WA-W72 | Renewals opens on Due: ACTIVE ending today to 13 days ahead, ACTIVE or EXPIRED that ended 1–30 days ago, never suspended, oldest expiry first | explore | pass |
| WA-W73 | Due filters All, 7 days, 14 days and Expired (`?range=`) and paging; tab, filter and page survive refresh, Back and Forward | explore | pass |
| WA-W74 | Renew from Due pre-fills the plan's price; one renewal on a double click; the member leaves Due and shows in History | explore | pass |
| WA-W75 | Dashboard "Expiring in 7 days" equals the 7 days filter and links to it | explore | pass |
| WA-W76 | Due at 390 and 768 px: cards, no sideways scroll | explore | pass |
| WA-W77 | `GET members/renewals-due`: trainer 403, bad range 400, another gym 403 | explore | pass |
| WA-W78 | A `?page=` past the end on Renewals Due, Members, Check-ins and the chat queues opens the last page; `0`, `-1`, `abc`, `2.5` show page 1 | explore | pass (BUG-0171 fixed) |
| WA-W79 | Member hub: two columns from 1024 px, one below; status, plan, expiry, contact, visits, renewals, badges | explore | pass |
| WA-W80 | Hub Check in: one check-in on a double click, "In the gym since" pill, button disabled, a second attempt gets a plain message | explore | pass |
| WA-W81 | Hub ⋮: Suspend and Remove ask first, Reactivate; staff have no Remove and the API refuses staff and trainer `DELETE` | explore | pass |
| WA-W82 | Remove member from the hub opens Members (Back doesn't return, the member's URL says Member not found); a refused remove stays with the API's error | explore | pass (BUG-0174 fixed, 15 of 15) |
| WA-W83 | Expired or suspended member: no Check in, Renew is primary | explore | pass |
| WA-W84 | Bad or another gym's member id on the hub: "Member not found" inside the shell | explore | pass |
| WA-W85 | Hub empty states: no visits, no renewals, no badges | explore | pass |
| WA-W86 | ⌘K finds members by name, email and membership number with a searching status; Enter opens the member | explore | pass |
| WA-W87 | ⌘K keyboard only: Tab to the button, arrows, Escape on an empty palette closes, focus returns; ⌘K and Ctrl+K | explore | pass |
| WA-W88 | ⌘K on a phone: 44 px button, palette at the top, 16 px input, 44 px+ options | explore | pass |
| WA-W89 | ⌘K matches `%` and `_` literally | explore | pass |
| WA-W90 | Phone check-in dialog: 16 px, 44 px search input, rows at least 44 px | explore | pass |
| WA-W91 | Phone Check-ins: row tap opens the member, 44 px Check out, time and duration, 44 px date filter | explore | pass |
| WA-W92 | Phone Members search and filter are 44 px with 16 px text | explore | pass |
| WA-W93 | Phone announcement dialog: stacked dates, sticky Cancel/Publish, labelled pin switch | explore | pass |
| WA-W94 | "Skip to content" is the first Tab stop and moves focus to the main content | explore | pass |
| WA-W95 | `/nope` shows the portal's not-found page; `/dashboard/nope` shows it inside the shell | explore | pass |
| WA-W96 | Dashboard stat cards link to their pages; the chart isn't a Tab stop | explore | pass |
| WA-W97 | Time and duration formats: "4:42 PM", "Under 1 min", "1 h 5 min" | explore | pass |
| WA-W98 | Check-ins with nobody in is one line; the header has Check in member | explore | pass |
| WA-W99 | Announcements: Expired filter, a count on every filter, one-line schedule | explore | pass |
| WA-W100 | Chat queues show a count on one page; at 390 px channels and conversation are separate views | explore | pass |
| WA-W101 | Leaderboard lifts: row click toggles, sticky "N unsaved changes" bar, Discard restores | explore | pass |
| WA-W102 | Settings section links jump to their section; each section saves on its own | explore | pass |
| WA-W103 | Settings: clearing the phone, Facebook link and logo saves and stays empty after reload | explore | pass |
| WA-W104 | Opening hours name every wrong day; an open day with an empty time shows an error; no sideways scroll at 390 px | explore | pass |
| WA-W105 | AI assistant shows "N questions left today" and counts down | explore | pass |
| WA-W106 | Register member starts on a plan with an expiry preview; "No plan" shows the date field | explore | pass |
| WA-W107 | Staff opening an owner page land on the dashboard with the access message once | explore | pass |
| WA-W108 | A progress bar shows on link navigation | explore | pass |
| WA-W109 | Sign-in: Show password is a Tab stop and toggles with Enter and Space | explore | pass |
| WA-W110 | A trainer or member signing in on the web keeps no session; an older session gets Sign out, which clears the cookies and revokes the refresh token | explore | pass (BUG-0173 fixed) |
| WA-W111 | ⌘K: Escape with text typed closes the palette | explore | pass (BUG-0172 fixed) |
| WA-W112 | Sign-in submitted before the page's JavaScript runs never puts the email or password in the URL | explore | fail (BUG-0179) |
| WA-W113 | Server actions after the security round, owner and staff at 1440 and 390 px: dashboard trend 7/30, check in (dialog and member page), check out; plans create, edit, deactivate, activate; announcements create, edit, archive; channels create, edit, archive, restore; message delete (socket and server action); reports dismiss and remove; join requests approve and decline; staff invite, resend (invitation and pending activation), cancel, add and remove a role, deactivate; badges create, ladder off and on, award; leaderboard approve, reject, config; billing payment on a QA invoice; role setting; bulk invite preview and import; members register, renew, suspend, reactivate, remove | explore | pass |
| WA-W114 | A server action replayed with another gym's id, a non-UUID id, an extra gym id argument or another role's call is refused and changes nothing (check-ins, plans, channels, messages, reports, join requests, staff, roles, badges, ladders, leaderboard, invoice, role setting, assistant actions) | explore | pass |
| WA-W115 | An action after signing out in another tab says "Your session has ended. Sign in again." and changes nothing; the chart shows it above itself and keeps its range; the open chat tab goes to sign-in | explore | fail (BUG-0183: plan save, check in and chat pass; the chart switch goes to sign-in with no message) |
| WA-W116 | Bulk invite: long or odd emails are answered fast; a sheet over 50 columns (header or one row) is refused with "The sheet has more than 50 columns"; emails over 255 characters and `name@...example` are Invalid in the preview and skipped with "Invalid email" on import | explore | pass (BUG-0184 fixed) |
| WA-W117 | Assistant: one question proposes an action; confirm runs it once, cancel changes nothing; the questions-left meter counts down; a used or cancelled action id is refused | explore | pass |
| WA-W118 | Staff-invite accept as a new person (web page and API) refuses a common password and one over 72 bytes (37 "é"), with the API's reason; a strong password joins | explore | pass (BUG-0181, BUG-0182 fixed) |
| WA-W119 | Activate, member-activate and reset-password (web page and API) refuse a common password and one over 72 bytes, and the page says why; a strong password works | explore | fail (BUG-0192: the API refuses them correctly, but the web pages say the link is invalid) |
| WA-W120 | A server action whose API call gets no response shows "Couldn't reach the server…", never the internal address | explore | not tested (no way to make one call fail without stopping the shared API) |
| WA-W121 | `awardBadge` replayed with its second argument missing, `null`, a string or `{}` answers "Member or badge not found.", not a 500 | explore | pass |
| WA-W122 | A membership ACTIVE in the DB but past its expiry date (gym's day): `members/me` and staff detail say EXPIRED; self, staff (API) and portal check-in refused `MEMBERSHIP_EXPIRED`; chat and member AI 403 `MEMBERSHIP_NOT_ACTIVE`; PR submissions 403 `MEMBER_NOT_ACTIVE` | explore | pass (BUG-0195 fixed) |
| WA-W123 | The same member in the portal: member page Expired with Renew primary and no Check in; Reactivate says to renew instead; dashboard "already expired" counts them; Renewals Due lists them as expired | explore | pass (BUG-0195 fixed) |
| WA-W124 | On the expiry day itself (expiry today): `members/me` ACTIVE, check-in, check-out and chat allowed | explore | pass |
| WA-W125 | Renew a lapsed membership (stored EXPIRED, or ACTIVE past its date): new expiry is the gym's today + the plan's days; an active one extends from its expiry (API and portal) | explore | pass |
| WA-W126 | Register with a plan: expiry is the gym's today + the plan's days (API and portal preview); a past expiry is refused (422 `INVALID_EXPIRY_DATE`) | explore | pass |
| WA-W127 | The hourly expiry job (`5 * * * *`) flips an ACTIVE row past its gym's date to EXPIRED and leaves an expiry-today row ACTIVE | explore | pass (two live runs, 12:05 and 13:05 UTC) |
| WA-W128 | Between 00:00 and 08:00 Manila with the API on `TZ=UTC`, yesterday's expiry is refused | explore | not tested live (run in the Manila evening); `membership-dates.int-spec.ts` passes with a fake clock (BUG-0197 fixed) |
| WA-W129 | Members list and the Check in member dialog show EXPIRED for an ACTIVE row past its date | explore | pass (BUG-0200 re-tested on `fix/expired-member-access`) |
| WA-W130 | Regression after the membership-dates fix: check in and out, members list and filters, Renewals Due and History, dashboard cards | explore | pass |
| WA-W131 | ACTIVE row past its date, gym's date ahead of the server's UTC date (API on `TZ=UTC`): `GET /members` status and filters, totals and pages; the portal list, Active and Expired filters, check-in dialog (refused), Renewals Due, member page, dashboard "already expired" | explore | pass (gym zone moved to UTC+14 to get the skew of 00:00 to 08:00 Manila) |
| WA-W132 | Staff acting on members: check in and out, renew an active member, weigh-in (API) for an active and an expired member, profile edit | explore | pass |
| WA-W133 | Renewing a stored-EXPIRED or an ACTIVE-but-past-expiry member in the portal makes them Active in the list, filters, member page, dialog, Renewals Due and History; check-in works | explore | pass |
| WA-W134 | Members list at 390 px: a membership on its last day reads "Expires <date>" | explore | fail (BUG-0209) |
| WA-W135 | Member food logs, AI usage, meal plan and workout suggestion refuse owner and staff tokens (403 `MEMBER_ACCESS_DENIED`); the member's own token gets 200 | explore | pass |
| WA-W136 | Remove member (web hub): gone from the list, their chat message shows deleted, the check-in is kept, their old token 401, re-invite of the same email works, a second removal 409 `MEMBER_DELETED` | explore | pass (copy: BUG-0262, BUG-0263) |
| WA-W137 | Suspend and reactivate from the web hub; suspending or reactivating a deleted member answers 409 `MEMBER_DELETED` | explore | pass |
| WA-W138 | A malformed id in member, chat, badge and leaderboard API routes answers 400 `INVALID_ID`, never 500; web member page shows not found | explore | fail (BUG-0264: channels, chat reports and workout sessions answer 400 with no code) |
| WA-W139 | Gym logo upload (Settings) and bulk-invite spreadsheet still work; logo restored afterwards | explore | fail (BUG-0261: files over 1 MB fail; small files pass) |
| WA-W140 | Forgot-password: 4 requests in an hour for one email all 204, the 4th sends nothing (masked address in the log); an unknown email gets the same 204 | explore | pass |
| WA-W141 | Sign-in throttle over IPv4: the 11th attempt in a minute gets 429 | explore | pass |
| WA-W142 | `GET /gyms/:code` returns name, code, logo and colours only, 429 after 30 a minute; the web gym-code login shows the gym name | explore | pass |
| WA-W143 | QR self check-in: no token 403 `MISSING_QR_TOKEN`, wrong token 403 `INVALID_QR_TOKEN`, the gym's token 201; app self and staff check-ins unchanged | explore | pass |
| WA-W144 | Workout save ending in the future 422 `WORKOUT_IN_FUTURE`, started over 30 days ago 422 `WORKOUT_TOO_OLD`; a normal save 201 | explore | pass |
| WA-W145 | Regression after the security scan fixes: owner and staff sign-in and sign-out, register, check in and out, renew, plans, announcements, staff invite, member hub | explore | pass |

Staff invitation API rules (no existence leak, typed data only, single use, other gyms) are covered by
`apps/api/test/integration/staff-invitations.int-spec.ts`. Run record: `runs/2026-12-11-staff-invitations.md`.

## Admin console

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| WA-A01 | A new admin's first sign-in sets up the authenticator (key, code, backup codes) and opens the console | pw `admin/admin.spec.ts` | pass |
| WA-A02 | Admin signs in with password and an authenticator code; the gym list shows Dev Gym | pw `admin/admin.spec.ts` | pass |
| WA-A03 | Admin verifies a submitted payment; it leaves Payments and the invoice shows Paid | pw `admin/admin.spec.ts` | pass |
| WA-A04 | Signed out, `/`, `/dashboard` and every dashboard URL go to the sign-in page; the console's `/api/admin/*` routes answer 401 | explore | pass |
| WA-A05 | A wrong email or password says "Invalid email or password" without telling which | explore | pass |
| WA-A06 | Every nav page loads at 1440, 768 and 390 px (Overview, Gyms, Invite gym client, Leads, Payments, Invoices, Users, Plans) | explore | pass |
| WA-A07 | A wrong authenticator code, letters in the code and a code already used (same and second browser) are refused with plain messages; Start over returns to the password | explore | pass |
| WA-A08 | Sign out removes the session; Back and dashboard URLs go to sign-in; the cookie is httpOnly, SameSite Strict, 1 hour | explore | pass |
| WA-A09 | 10 failed sign-ins in a minute are refused; the 15-minute lock is per account (another admin signs in after a minute) | explore | pass |
| WA-A10 | The "too many attempts" message gives the real wait | explore | pass (BUG-0175 fixed: the route throttle's message also says repeated failures lock sign-in for 15 minutes) |
| WA-A11 | An expired session cookie goes to sign-in from every dashboard URL | explore | pass |
| WA-A12 | A session cookie the API refuses (e.g. after a secret rotation) goes to sign-in with "Your session has ended" from every dashboard page and from a client action | explore | pass |
| WA-A13 | Gyms: search by name and code, no-match state, `%` and `_` literal, status filters, unknown status ignored; footer "4 gyms" on one page | explore | pass |
| WA-A14 | Users: search, no-match state, footer range "1–20 of 36" and "21–36 of 36" | explore | pass |
| WA-A15 | Out-of-range or invalid `page` in the URL opens the last page or page 1; list search stops at 100 characters | explore | pass |
| WA-A16 | Overview numbers match the lists (gyms, users) | explore | pass |
| WA-A17 | Invite gym client: pay-first gym (invoice, locked), trial gym (14 days), one gym on a double click | explore | pass |
| WA-A18 | Invite gym client: a taken or badly formatted code, a bad email, a short owner name, blank names or no plan gives a plain reason on the field, and the first such field gets focus | explore | pass (BUG-0176 fixed for `qa@example.c`) |
| WA-A19 | Invite gym client: a gym or owner name of only spaces is refused (400, nothing created); names are saved trimmed | explore | pass |
| WA-A20 | Gym detail: suspend after confirming (Escape cancels), then activate; extend trial; the API refuses -1, 2.5 and 366 days (QA gyms only) | explore | pass |
| WA-A21 | An unknown or invalid gym id and an unknown dashboard URL stay in the console with "not found" | explore | pass |
| WA-A22 | Payments: reject needs a reason and sends the invoice back to Open with it; verify after confirming marks it Paid and the subscription Active; a second verify is a no-op | explore | pass |
| WA-A23 | Verify records which admin confirmed the payment | explore | pass |
| WA-A24 | Leads: mark contacted, reject with a note, convert (form pre-filled, lead shows Converted) | explore | pass |
| WA-A25 | Plans: create (one on a double click) and delete after confirming; AI allowances refuse values outside 0–1000 or with 3 decimals | explore | pass |
| WA-A26 | Plans: blank, very long names and out-of-range prices or sort order are refused with a plain message, no 500 | explore | pass (BUG-0176 fixed) |
| WA-A27 | Forms show plain messages, not raw API validation text; reject reason stops at 300 characters, lead note at 500 | explore | pass |
| WA-A28 | 390 px: no sideways page scroll, every table column reachable | explore | pass |
| WA-A29 | Sign-in banner reads "INTERNAL · <env>" below 640 px and the full text above; wordmark only, no placeholder logo | explore | pass |
| WA-A30 | Keyboard: sign-in, sidebar, page actions, filters and rows reachable with focus rings; ⌘K and Ctrl+K palette opens, navigates and closes with Escape; confirm dialogs close with Escape | explore | pass |
| WA-A31 | Plan editor modal: Escape closes, focus moves in and stays inside, close button named | explore | pass |
| WA-A32 | Phone menu drawer: focus moves in, Tab stays inside, Escape closes and focus returns to Open menu | explore | pass |
| WA-A33 | Form labels are tied to their fields and row links name their gym | explore | pass (BUG-0178 fixed) |
| WA-A34 | Gym staff and owner tokens (and none or garbage) are refused on admin API routes, also through the console's cookie; the MFA step token is refused | explore | pass |
| WA-A35 | The admin token is refused on gym routes and as a refresh token | explore | pass |
| WA-A36 | Console BFF refuses a cross-site or missing Origin (403) and a non-JSON body (415) | explore | pass |
| WA-A37 | Unknown or non-UUID ids on the admin API give 404 with a code or 400 `INVALID_ID`, not 500; deleting a plan twice gives 204 then 404 | explore | pass |
| WA-A38 | List footers and Next/Previous after the kit change (gyms, users, invoices) | explore | pass |
| WA-A39 | ⌘K and Ctrl+K palette: opens, filters, Enter navigates, Escape closes an empty palette | explore | pass |
| WA-A40 | Palette: Escape with text typed closes it | explore | pass (BUG-0172 fixed) |
| WA-A41 | Verify a VOID invoice: 409 `INVOICE_NOT_PAYABLE`, subscription unchanged | explore | pass |
| WA-A42 | Three verifies at once: paid once, the elapsed period extended once; verify again is a no-op | explore | pass |
| WA-A43 | Reject after verify (and on a VOID invoice): 409 `INVOICE_NOT_AWAITING` | explore | pass |
| WA-A44 | Invite a gym onto an inactive billing plan: 404 `PLAN_NOT_FOUND`, nothing created | explore | pass |
| WA-A45 | Sign-in 429s: `LOGIN_LOCKED` for a lock, no code for the per-IP route throttle | explore | pass (`LOGIN_RATE_LIMITED` not reachable from one IP) |
| WA-A46 | A failed browser request says the server couldn't be reached; nothing else says so | explore | pass (server-side load with the API down not tested) |
| WA-A47 | Plan editor: the console's limits match the API's, so every refusal names its field | explore | pass (BUG-0176 fixed) |
| WA-A48 | Gym page extend-trial days input has a name | explore | pass (BUG-0178 fixed) |
| WA-A49 | Subscription `updated_at` moves on verify and extend trial | explore | pass (BUG-0177 fixed) |
| WA-A50 | Regression: sign-in with TOTP, sign-out (Back goes to sign-in), gym and user search, filters and paging, extend trial, suspend and activate, Payments verify, Leads contacted and convert, Plans create (one on a double click), edit and delete | explore | pass |
| WA-A51 | 390, 768 and 1440 px: no sideways page scroll on every console page | explore | pass |
| WA-A52 | Setting the admin inactive in the DB refuses the next API request (401) and the console goes to sign-in with "Your session has ended"; reactivating doesn't revive the old cookie; an inactive admin's sign-in says "Invalid email or password" | explore | pass |
| WA-A53 | Resetting the admin's password (`admin-qa.ts create`) ends the old session at once; sign-in with the new password and TOTP works | explore | pass |
| WA-A54 | Invite gym client creates the QA gym with the code typed (6 characters, `^[A-Z0-9]{3,12}$`) | explore | pass (generated codes from `gym-code.generator.ts` are 12 characters, unchanged) |
| WA-A55 | Regression after the security round: sign-in with password and TOTP (twice), sign-out; Back and dashboard URLs go to sign-in | explore | pass |
| WA-A56 | Admin console after the membership-dates fix: sign-in with password and TOTP (twice), Overview "Check-ins Today" matches the database's gym day | explore | pass |
| WA-A57 | Audit log: gym status change, trial extend and plan create, update and delete each listed by `GET /admin/audit-log` with the admin id and no personal data | explore | pass (BUG-0265: plan names stored; `ORG` vs `ORGANIZATION`) |
| WA-A58 | Admin sign-out (API and console): the old admin token gets 401 | explore | pass |
| WA-A59 | `admin_audit_log` refuses UPDATE, DELETE and TRUNCATE in the database | explore | pass |
