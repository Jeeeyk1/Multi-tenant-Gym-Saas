# Check-in, presence and Home test runs — 2026-12-11

## Run 1: QA round 3 re-test

- **Build:** `fix/qa-round-3@4ecc679` (round 3 fixes, not merged yet; Metro on 9005 and the API on 9001 from this
  worktree, migration 0074 applied)
- **Device:** iPhone 17 Pro simulator, iOS 26.4. A second simulator was running the staff re-test at the same time.
- **Who:** `qa-checkin-home` agent, 2026-12-11 between 4:30 and 5:35 am device time

Accounts: the fixture member and staff only. Test data: two closed check-ins planted in the local database for
Recent visits (a 570-minute visit and an auto check-out) and one Quick add meal (`QA carbs meal`, 140 g carbs)
logged through the API for the Carbs bar. All three were deleted at the end. The fixture member ends checked out,
hidden from Who's here, and in dark mode; no scenario was reset because the other run shared the member.

### Flows

Flow 04 now taps the Who's here switch by its label (`Show me in this list`, `index: 1`, since the title next to it
has the same text) instead of by its value; the label was added for BUG-0070.

| Flow | Result |
|------|--------|
| 01-home-and-qr | pass (greeting "Still grinding, Dev?" at 4:35 am) |
| 02-self-check-in-and-out | pass |
| 03-staff-check-in | pass |
| 04-whos-here-visibility | pass (switch tapped by label) |

All four passed together in 5 min 15 s.

### Checks

| Check | Result |
|-------|--------|
| BUG-0066: staff check-out, then Train → Home: row, tab label and dot clear | pass |
| BUG-0066: staff check-out while in the background for 20 s, then reopen: row and dot clear | pass |
| BUG-0066: reopen within a few seconds of the last fetch | still shows Checked in (15 s staleTime; noted, not a bug) |
| BUG-0068: check-in made by staff while Check in is open, then slide: Here now 1, streak shown | pass (twice) |
| BUG-0067: Who's here count readable (0 and 1) | pass |
| BUG-0069: Who's here and Membership show a bare chevron | pass (visual) |
| BUG-0069: back button's VoiceOver label | fail (BUG-0069: still "(tabs)", hierarchy, 3 times) |
| BUG-0070: switch labelled "Show me in this list"; people, check mark and clock icons hidden | pass (hierarchy) |
| BUG-0071: after 9 pm band (4:35–4:47 am) greeting "Still grinding?", spoken "Still grinding, Dev?" | pass |
| Greeting at 5:02 am switches to "Good morning" | pass |
| BUG-0072: renewal history "₱1,500.00" and "Cash" | pass |
| BUG-0073: "9 h 30 min" and "Auto checked out" in Recent visits | pass |
| BUG-0045: Carbs bar visible on Home and Nutrition, dark mode | pass |
| BUG-0045: Carbs bar visible on Home and Nutrition, light mode | pass |
| BUG-0047: login reached via the activate link's "Already activated? Sign in"; "← Change code" opens the code screen | pass (4 of 4, tapped on the text and at the row's centre) |
| BUG-0096: Me tab avatar initials not clipped | pass (two visits) |
| Status bar in light mode | fail (BUG-0097) |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0097 | low | Light mode: the status bar (time, Wi-Fi, battery) is white on the light background and can't be read |

Re-test verdicts: BUG-0045, 0047, 0066, 0067, 0068, 0070, 0071, 0072, 0073 and 0096 marked fixed (pending merge);
BUG-0069 stays open (VoiceOver label).

### Notes

- Maestro: on the BUG-0047 path a text-selector tap on "← Change code" does nothing on the first tap (6 of 6),
  while a coordinate tap at the same point works first time. A flow for this path should tap by point. The normal
  code → login path works with the text tap.
- The two-simulator `maestro hierarchy` problem was avoided by forcing a failed assertion at the end of each ad-hoc
  flow, so `maestro test` saved this device's hierarchy in its debug output.
- `takeScreenshot` in `maestro test` only accepts paths inside the run's output folder now (plain names work).
- Testing before 7 am earned the fixture member the Early Bird badge (10 check-ins before 7 am); its popup blocks
  the next launch until dismissed. `clean` doesn't remove badges.
- On the Me tab the Appearance row reads ", Appearance, Dark mode" (a leading empty icon glyph) and its switch
  isn't a separate element. Not filed: outside this area and the same class as BUG-0031.
- When Home or Me is scrolled, content scrolls under the transparent status bar (e.g. "Dev" behind the time).
  Not filed: cosmetic and common on iOS; for the UX review to judge.

## Run 2: UX round check

- **Build:** `ux/round-1@4185c1b` (UX round, not merged yet; Metro on 9005 from this worktree, API on 9001)
- **Device:** iPhone 17 Pro simulator "FitOps UX", iOS 26.4, with a second QA agent on the other simulator
- **Who:** `qa-checkin-home` agent, 2026-12-11 between 8:15 and 8:40 am device time

Accounts: the fixture member and staff (the flows' scripts). Home, Check in, Who's here and Membership were checked
in dark and light mode and at extra-extra-large text. The member ends checked out and hidden.

### Flows

No flow changes were needed.

| Flow | Result |
|------|--------|
| 01-home-and-qr | pass |
| 02-self-check-in-and-out | pass |
| 03-staff-check-in | pass |
| 04-whos-here-visibility | pass (still reaches Who's here after one scroll) |

All four passed together in 4 min 56 s.

### Checks

| Check | Result |
|-------|--------|
| Home order: greeting → Today → This week → weigh-in row → AI coach → Who's here | pass |
| Home side padding 16 pt | pass |
| Home VoiceOver labels (hierarchy): greeting, Today, week days, weight, AI coach, Who's here; no glyphs | pass |
| Dock: labels on all five tabs, Check in uses the qr-code icon; tab labels without glyphs | pass |
| Check in tab: labels without glyphs (Slide to check in, Show my QR instead, visits) | pass |
| Who's here and Membership headers (ScreenHeader, back chevron) | pass |
| Light mode: Home, Check in, Who's here, Membership | pass, except the Who's here switch's off state (noted on BUG-0109) |
| XXL text after a relaunch: Home, Check in, Who's here, Membership | pass |
| Text size changed while the app is open | fail (BUG-0110) |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0110 | low | Changing the iOS text size while the app is open leaves Home's text at mixed sizes, clipped and truncated, until a relaunch |

Duplicates updated: BUG-0109 (Who's here switch in light mode), BUG-0106 (its Me half is fixed on this build).
