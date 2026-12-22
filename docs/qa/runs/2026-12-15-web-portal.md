# Web portal and admin console test runs — 2026-12-15

## Run 1: first exploration per role

- **Build:** `ux/web-review@76993c2` (latest `develop` plus docs), Next and Nest dev servers: API on 9001, portal on
  9002, admin console on 9003, local database with the dev fixtures
- **Browser and widths:** Chromium (Playwright 1.65), 1440 x 900, plus 390 x 844 for the phone checks
- **Who:** `qa-web-portal` agent, first run for the area, right after the UX review
  (`docs/ux/reviews/2026-12-15-web-portal.md`)
- **Smoke suite:** not run (not asked for a regression pass)
- **Scope:** every portal page as owner, staff and trainer; forms, validation and flows with throwaway data
  ("QA " names, `qa+…@example.com` members). All test data was removed at the end (members, plans, announcements,
  the custom badge, the staff invitation, the chat channel and messages, the leaderboard lift with its ladders and
  cycle). The staff leaderboard switch and the gym's opening hours are back to what they were.
- **AI:** 2 assistant questions (limit 3).

Visual issues from the UX review (icons, button text contrast, headers, narrow layouts) are UX findings and were not
filed again.

### Access per role

| Check | Result |
|-------|--------|
| WA-W15 Owner reaches every page; the menu has Billing, Staff and Settings | pass |
| WA-W16 Staff: Billing, Staff and Settings are missing from the menu and their URLs go to the dashboard; the other pages open | pass |
| WA-W17 Trainer: sign-in and every `/dashboard` URL go to "Trainers use the mobile app" | pass |
| WA-W18 API refuses what the role can't do (staff: staff list, role settings, billing, profile, hours, reports, custom badges, plans, member delete; trainer: also plans, renewals, assistant, announcements, renew, suspend) | pass |
| WA-W19 Another gym's members, member ids, plans and announcements are refused or "not found" for every role | pass |
| WA-W20 Staff don't see owner-only actions | fail (BUG-0143) |

### Members, check-ins, renewals

| Check | Result |
|-------|--------|
| WA-W21 Register: empty form, bad email, duplicate email (also a fixture's) are refused with clear messages | pass |
| WA-W22 Register: double click creates one member | pass |
| WA-W23 Register with the seeded plan (E2E-2 from 2026-12-10) | pass (fixed) |
| WA-W24 Register: past expiry date is refused | fail (BUG-0146) |
| WA-W25 Register: long name and other long or large inputs give a clear message | fail (BUG-0144) |
| WA-W26 Register: phone must look like a phone number | fail (BUG-0148) |
| WA-W27 Members list: Active, Expired and Suspended filters, search by email and number, no-match state, next page | pass |
| WA-W28 Members search with `%` or `_` matches only those characters | fail (BUG-0149) |
| WA-W29 Unknown member id stays in the app with "not found" | fail (BUG-0138) |
| WA-W30 Check in from the top bar; already checked in, expired and suspended members are refused with a message | pass |
| WA-W31 Staff check a member out from In the gym now | pass |
| WA-W32 Suspend after confirming, then Reactivate | pass |
| WA-W33 Renew: plan chosen, double click saves one renewal, new expiry = old expiry + 30 days, Renewals page lists it | pass |
| WA-W34 Renew: negative amount is refused | pass |
| WA-W35 Renew: amount filled from the chosen plan | fail (BUG-0139) |
| WA-W36 Renew and invite errors are plain language | fail (BUG-0147) |
| WA-W37 Owner removes members, including one with a renewal and check-ins; staff can't | pass (staff see the button: BUG-0143) |

### Plans, announcements, badges, leaderboard

| Check | Result |
|-------|--------|
| WA-W38 Plan form: empty, negative price, zero and fractional days are refused | pass |
| WA-W39 Plan: create (double click saves one), edit name and price, deactivate after confirming | pass |
| WA-W40 Plan duration and price have upper limits | fail (BUG-0145, BUG-0144) |
| WA-W41 Prices are formatted (`₱1,500.00`) | fail (BUG-0150) |
| WA-W42 Announcement: empty and whitespace refused; expiry before publish or in the past refused | pass |
| WA-W43 Announcement: staff post one; scheduled one shows Scheduled; archive after confirming | pass |
| WA-W44 Announcement edit keeps its publish and expiry times | fail (BUG-0140) |
| WA-W45 Custom badge: owner creates one (double click saves one); staff have no New badge | pass |
| WA-W46 Award a custom badge from the member page (staff and owner) | pass |
| WA-W47 Leaderboard: enable a lift; it shows on the board and gets a default ladder; ladder Save is off for an invalid order | pass |
| WA-W48 Leaderboard: switching a lift off removes it | fail (BUG-0141) |
| WA-W49 Owner turns off "Staff can manage the leaderboard": after a new sign-in staff lose Configure and the API refuses; turning it back on works | pass |

### Chat, staff, settings, assistant, session

| Check | Result |
|-------|--------|
| WA-W50 Chat: send as owner and staff, whitespace can't be sent, delete after confirming (gone after reload) | pass |
| WA-W51 Chat: create a channel, a duplicate name (any case) is refused, archive after confirming | pass |
| WA-W52 Reported messages (reported by the fixture member through the API): staff dismiss one and remove one | pass |
| WA-W53 Staff invite: pending, duplicate pending (any case), already on the team; resend; cancel after confirming | pass |
| WA-W54 Settings: gym profile saves; an invalid link is refused | pass (wording: BUG-0147; long link: BUG-0144) |
| WA-W55 Settings: opening hours show the saved times and save unchanged | fail (BUG-0142) |
| WA-W56 Assistant: owner question answered from the gym's data; staff revenue question declined | pass |
| WA-W57 Sidebar name and dashboard greeting | fail (BUG-0135) |
| WA-W58 `/<unknown code>/login` says "Code not found" | fail (BUG-0136) |
| WA-W59 Phone: the menu drawer takes focus and closes with Escape | fail (BUG-0137) |
| WA-W60 Phone and keyboard: renew and check-in dialogs fit at 390 px, Tab stays inside, Escape closes | pass |
| WA-W61 An expired session refreshed by two requests at once stays signed in | fail (BUG-0151) |

### Admin console

| Check | Result |
|-------|--------|
| WA-A04 Signed out, `/` and `/dashboard` go to the sign-in page | pass |
| WA-A05 Wrong email or password says "Invalid email or password" without telling which | pass |
| WA-A06 Gyms, plans, invoices, payments, leads and users | blocked (no admin account and MFA, below) |

## Bugs filed

| Id | Severity | Title |
|----|----------|-------|
| BUG-0135 | medium | Portal sidebar shows no user name and the dashboard greeting reads "Good evening, · Tuesday" |
| BUG-0136 | medium | Sign-in page for an unknown gym code shows a normal sign-in form instead of "Code not found" |
| BUG-0137 | medium | Phone width: Escape doesn't close the menu drawer and focus stays on the menu button |
| BUG-0138 | medium | An unknown member id shows Next's bare 404 outside the portal |
| BUG-0139 | low | Renew dialog: "Amount paid" stays empty after a plan is chosen |
| BUG-0140 | high | Editing an announcement moves its publish and expiry times back by the UTC offset |
| BUG-0141 | high | Leaderboard config: switching a lift off and saving leaves it on the leaderboard |
| BUG-0142 | medium | Settings: opening hours never show the saved times; Save hours unchanged gives "Internal server error" |
| BUG-0143 | medium | Staff see owner-only actions (plans, Remove member) that fail with "Missing permission: …" |
| BUG-0144 | medium | Long text or a large price gives "Internal server error" |
| BUG-0145 | low | A plan can last 99,999,999 days, and registering on it gives "Internal server error" |
| BUG-0146 | medium | Register accepts a past expiry; the member is Active but refused at check-in |
| BUG-0147 | low | Raw API validation text in the renew, invite and settings forms |
| BUG-0148 | low | Register accepts letters as a phone number |
| BUG-0149 | low | Member search treats `%` and `_` as wildcards |
| BUG-0150 | low | Prices show unformatted (`₱499.5`, `₱1500`) |
| BUG-0151 | medium | Two requests refreshing an expired session at once sign the person out |

BUG-0135 to BUG-0139 were found by the UX review and confirmed here. BUG-0147 includes E2E-3 from
`2026-12-10-web-admin.md`.

## Not tested, and why

- **Admin console after sign-in:** the fixture wrapper has no admin account and admin sign-in needs MFA. The only
  documented way to get an admin locally is the E2E suite, which creates one in its own `gym_saas_e2e` database on
  ports 9041–9043 (`docs/03-engineering/e2e-testing.md`); `db/scripts/reset-admin-mfa.ts` only clears an existing
  admin's authenticator and still needs their password. The CI smoke tests WA-A01 to WA-A03 cover sign-in, the gym
  list and verifying a payment.
- **Saving Edit roles** on a fixture staff account (it would change a fixture's roles). The dialog's Save stays enabled
  with no role ticked; what the API does then wasn't checked.
- **Deactivating staff**, **bulk invite**, **join requests** (none pending), **pending PR approvals** (none),
  **logo upload**, **theme colours** and **billing payment** (the gym's subscription is active, nothing to pay).
- **Assistant actions that change data** (confirm and cancel), to stay within the AI limit.
- **Invitation emails:** sending fails locally ("could not be sent"), as expected without an email provider.

## Notes

- The API's permission checks and tenancy checks held everywhere they were tried; every role problem found is a
  page showing a button the API then refuses.
- An archived announcement that was scheduled for later reads "Published Dec 18" (a future date). Minor, not filed.
- A suspended member's check-in refusal shows inside the dialog but no toast, unlike the expired one. Minor, not filed.
- My first scripts reused saved sessions in new browser contexts; the rotated refresh token wasn't saved back, which
  signed the owner out once. The scripts now save the session after each run. The separate parallel-refresh problem
  (BUG-0151) was reproduced on purpose with two requests at once.
- One API probe early in the run (`PUT role-settings/STAFF_MANAGES_LEADERBOARD {enabled: true}` as owner) wrote the
  default value. The setting was already on (staff could open Leaderboard config in the crawl just before), and the
  override table was empty afterwards, so nothing changed.
- No secrets were printed. Scripts and screenshots are in `.qa-output/web/` (gitignored).
