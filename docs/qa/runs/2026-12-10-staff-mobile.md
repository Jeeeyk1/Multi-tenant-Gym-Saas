# Staff screens (mobile) test runs — 2026-12-10

## Run 1: first run

- **Build:** `test/qa-new-areas@4710331` (latest develop plus the new QA agent files; no app changes)
- **Device:** iPhone 17 Pro simulator, iOS 26.4 (Metro on 9005, API on 9001 from this worktree)
- **Who:** `qa-staff-mobile` agent, 2026-12-10 22:50 to 2026-12-11 00:45 Manila time

First run for this area, so the flows are new: `01-dashboard-and-tools`, `02-find-member`, `03-manual-check-in`
and `04-post-announcement` in `apps/mobile/.maestro/staff-mobile/`, with `scripts/staff-qa.js` (registers and
deletes the throwaway member for 03, archives leftover "QA Flow" announcements) and a new subflow
`subflows/sign-in-staff.yaml` (signs in any staff account and waits for the dashboard). Run together, 04 passed and
01, 02 and 03 failed on BUG-0081 (3 min). Without the member-count assertion, the rest of 01 passed.

Accounts: the fixture staff, trainer and owner; the fixture member only for reading (their detail, and a manual
check-in attempt through the API that the API refused). Three throwaway members (`qa+smren`, `qa+smsus`,
`qa+smdesk` at example.com) were registered and deleted through the owner API. For the renewal and expiry checks,
`qa+smren` was given the Monthly plan and set to EXPIRED in the local database; two PR submissions for it were
planted in the database (the photo upload endpoint returned 500 locally, probably because storage isn't reachable
from this network). "QA " announcements were archived through the API and then deleted from the local database.
The fixture member ends checked out and on scenario `clean`. The insights assistant used 2 AI requests.

| Check | Result |
|-------|--------|
| Flow 01: staff dashboard, tiles, More tools, Sign out | fail (BUG-0081: Total members 0); everything else passes |
| Flow 02: Members → search MBR-DEV001 and "dev member" → detail | fail (BUG-0081, three times) |
| Flow 03: Check-ins → Check in → Search → check in the throwaway member → Out | fail (BUG-0081: "No members found") |
| Flow 04: post "QA Flow staff notice", archive it, see it under Archived | pass |
| Dashboard counts for staff, owner and trainer | fail (BUG-0081) |
| Members list, search, filters | fail / blocked (BUG-0081: raw "limit must not be greater than 100") |
| Member detail by deep link (staff and trainer views) | pass |
| Renew a member with a plan | pass (expiry +30 days; Renewals lists it) |
| Renew a member with no plan | fail (BUG-0082, twice) |
| Renewal history on member detail | fail (BUG-0089) |
| Suspend, then reactivate an active member | pass |
| Reactivate an expired member | fail (BUG-0086, twice) |
| Check-ins tab: active list, Out | pass |
| Suspended / expired / unknown member check-in (API) | pass (403 / 403 / 404) |
| Manual check-in of fixture members (API) | fail (BUG-0093: seed ids only; a registered member works) |
| Announcements: required fields | pass |
| Announcements: past expiry date | fail (BUG-0091, app and API) |
| Announcements as trainer: read only | pass |
| Plans and Renewals screens (staff) | pass |
| Award a badge | blocked (BUG-0081) |
| Leaderboard: approve, reject with a required reason, Config | pass |
| AI assistant: owner question (1 of 40) | pass |
| AI assistant: staff revenue question refused in plain words (1 of 15) | pass |
| Trainer More tools | pass |
| Trainer deep links to Plans, Renewals, AI assistant | fail (BUG-0083, twice) |
| Staff-only account on the /chat deep link | fail (BUG-0084, twice) |
| Trainer Switch to member view | fail (BUG-0090, twice) |
| Staff chat via More, channel chips | pass for opening; fail for the chips (BUG-0085, twice) |
| More profile card | fail (BUG-0092) |
| Dashboard header | fail (BUG-0088) |
| VoiceOver labels (hierarchy) | fail (BUG-0087) |
| Editing announcements, scheduled publishing, confirming an AI action, deleting a chat message | not tested (no edit in the app; needs the scheduler; AI budget; time) |
| QR scan with the camera, push notifications, haptics | not tested (simulator) |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0081 | high | Staff app: Members list, member counts, manual check-in search and badge awards are all empty ('limit must not be greater than 100') |
| BUG-0082 | medium | Renew membership fails for a member with no plan, with the raw API message 'planId is required when member has no assigned plan' |
| BUG-0083 | medium | Trainer can open Plans, Renewals and the AI assistant by deep link: misleading 'No plans yet' / 'No renewals yet' and raw 'Missing permission: insights.query' |
| BUG-0084 | medium | Deep link /chat opens the member app for a staff-only account; Home then says 'Couldn't load your home screen' and only a relaunch gets back |
| BUG-0085 | medium | Staff Community chat: channel chip labels are clipped and can't be read |
| BUG-0086 | medium | Reactivate on an expired member shows them 'Active' although their expiry has passed and check-in is still refused |
| BUG-0087 | low | Staff screens: VoiceOver reads icon glyphs (More rows, dashboard tiles, member actions) and back and close buttons have no label |
| BUG-0088 | low | Staff dashboard: the 'Dashboard' title is clipped at the top |
| BUG-0089 | low | Member detail (staff): renewal history shows '1500 · CASH' unformatted, while Renewals shows '₱1,500.00 · Cash' |
| BUG-0090 | low | Trainer: 'Switch to member view' puts a trainer who hasn't done member onboarding into onboarding, with no way back to the staff view |
| BUG-0091 | low | Announcements: an expiry date in the past is accepted, and staff see the post as 'Published' though members never see it |
| BUG-0092 | low | Staff More: the profile card's email line is empty |
| BUG-0093 | low | Dev seed: fixture member ids aren't valid UUIDs, so staff manual check-in refuses every fixture member with 'memberId must be a UUID' |

The three leads from earlier runs all reproduced: "Total members 0" is BUG-0081 (cause: the app asks for 200
members, the API allows 100), the VoiceOver glyphs in More are part of BUG-0087, and "memberId must be a UUID" is
BUG-0093 (seed ids only).

### Notes

- Flow fixes while writing them: a tab tap right after sign-in is sometimes swallowed, so flows 02 to 04 retry it;
  dashboard tiles, the Check in button and the sheet's tabs are single elements whose labels start with an icon
  glyph, so they're matched with `.*, Check in`, `.*, Search` and `.*[0-9]+, Total members`; Sign out sits under
  the dock until More is scrolled.
- While BUG-0081 is open, flows 01 to 03 fail by design. Member detail can still be opened with
  `gymSaasMobile://member/<member id>`.
- A form sheet's text fields sit under the keyboard (announcement Expires at, Publish now), so taps from a flow
  land on keyboard keys; tap a label to close the keyboard first.
- `GET /gyms/:gymId/leaderboard/exercises` answers 500 instead of 404 (it matches `leaderboard/:exerciseId` with a
  non-UUID id); outside this area, not filed.
