# Mobile AX5 sweep test runs — 2026-12-24 (simulator B)

## Run 1: final pass for the AX5 sweep

- **Build:** `fix/mobile-rc-round@ae5524aa` (not merged), plus the uncommitted `subflows/dismiss-badge-popup.yaml`
  change (scroll to Later first, left by the earlier stopped run). Metro on 9005 from the `mobile-fixes` worktree;
  the API on 9001 runs develop.
- **Device:** iPhone 17 Pro simulator "FitOps UX", iOS 26.4 (UDID 001BA59B…), dark appearance
- **Who:** `qa-nutrition-calendar` agent, 2026-12-24 from 04:11 local time (Asia/Manila)

### Setup

- The simulator was found at AX5 (`accessibility-extra-extra-extra-large`) from the earlier stopped run. It was set
  back to `large` and the app stopped before starting.
- The fixture member's profile was checked through the API and was as expected: pace Balanced, 2,310 kcal, 151 g
  protein, 84 kg, target 76 kg, metric units. No scenario was seeded (another agent used the same member on
  simulator A, and workout data had to be kept). Today's log was empty.
- The first sign-in attempt failed in Maestro's driver ("SpringBoard probably crashed" while stopping the XCTest
  runner), not in the app; the retry passed.

### Checks

| Check | Result |
|-------|--------|
| Default size: Home, Me, Edit profile, Nutrition, Chat compared with screenshots from before the sweep (21:24 on 2026-12-23) | pass (same layout; Nutrition's "Change targets" link is from BUG-0185) |
| Profile ranges, kg: Weight 9084 shows "Enter a weight between 30 and 300 kg." under the field; Save shows "Some body metrics are outside the allowed range. Check the values marked in red." and keeps the screen; Me still shows 84 kg (API 84) | pass |
| Profile ranges, lb (units set to imperial through the API, then back to metric): fields show 185.2 / 167.6 lb and 5 ft 11 in; Weight 9084 shows "Enter a weight between 66.2 and 661.3 lb."; Save shows the banner and doesn't save | pass |
| BUG-0202 at AX5, twice: Cancel and Save on the top row, "Edit profile" under them; Target weight "76 kg" under its label | pass (BUG-0202 fixed) |
| BUG-0202 at AX5: change Target weight and Save (76 → 77, then 77 → 76 to restore) | pass, twice (Me and the API showed each value; the plan stayed 2,310 kcal / 151 g) |
| BUG-0201 at AX5, twice: "Dev Member" and the equipped-badge icons on screen | pass (BUG-0201 fixed; the email still wraps inside the address, as before) |
| BUG-0203 at AX5, twice: Membership titles whole; plan, number and expiry under their labels | pass (BUG-0203 fixed) |
| Home at AX5 (greeting, Today, week card, weight card, AI coach, Who's here) | pass |
| Weigh-in sheet at AX5: text, field, Save and Cancel on screen | pass (the sheet fits without scrolling) |
| Check in at AX5: status card, slider ("Slide", the intended short label), history | pass |
| QR sheet at AX5: title, QR, Done | pass (the membership number wraps at its hyphen, "MBR- / DEV001") |
| Who's here at AX5: count, Show me in this list, empty state | pass |
| Nutrition at AX5: Today card, Change targets, Log a meal, Meal idea, empty Meals | pass |
| Log a meal sheet and Quick add at AX5 | pass |
| Change targets sheet at AX5 | fail (BUG-0211: "Ba/la/nc/ed" beside Recommended; the Daily column is cut on every card; Save targets reachable) |
| Progress calendar at AX5: Nutrition and Workouts tabs, legend | pass |
| Calendar day sheet at AX5 | not tested (the ad-hoc flow's Close tap hit the sheet backdrop; see notes) |
| Chat tab at AX5 | fail (BUG-0212: "Announcement / s", subtitle cut to "News from y…") |
| General channel at AX5: header, messages, composer | pass |
| Browse channels and Announcements at AX5 (empty states) | pass |
| AI coach screen, Coach chats list, a chat, its options sheet, Rename sheet, New chat, Delete confirmation at AX5 | pass (the delete confirmation is the system alert; no AI request) |
| Blocked people at AX5 | pass |
| Delete account at AX5 (opened only): what's deleted and kept, password field, Delete account button | pass |
| Sign out at AX5 | pass |
| Gym code screen at AX5: code field, Continue reachable after closing the keyboard | pass |
| Sign in at AX5: fields, Show, Forgot password, Sign in, then Home | pass |
| Sign in at AX5: the Email keyboard's "next" key | fail (BUG-0214: closes the keyboard instead of moving to Password; Password sits under the keyboard; predates the branch) |
| Regression, default size: nutrition-calendar 01-quick-add | pass |
| Regression: ai-coach 01-open-coach, 02-chat-message | pass, 2 of 2 (1 AI request; flow 01's clean-up deleted the earlier run's "QA AX5 coach chat about recovery") |
| Regression: checkin-home 01–04 | pass, 4 of 4 |
| Regression: chat-community 01–03, 05, 06 | pass |
| Regression: chat-community 04-announcements | pass on its own; in the folder run it failed after 1 s in its `create-notice` setup script (most likely the API's 10 sign-ins a minute after flows 01–03), not the app |
| Regression: auth-onboarding 01–07 through `db/qa/throwaway-member.ts` (flows from this worktree by absolute path) | pass, 7 of 7 (throwaway member removed) |

### Bugs

| Id | Severity | Title |
|----|----------|-------|
| BUG-0211 | medium | Change targets sheet at AX5: 'Balanced' breaks letter by letter beside Recommended, and the Daily kcal column of every pace card runs off the right edge |
| BUG-0212 | low | Chat tab at AX5: the Announcements row title breaks mid-word ('Announcement / s') and its subtitle is cut to 'News from y…' |
| BUG-0214 | low | Sign in: the Email keyboard's 'next' key closes the keyboard instead of moving to Password; at AX5 the Password field is hidden under the keyboard |

Marked fixed on the board (`fixedIn: fix/mobile-rc-round@ae5524aa`, with a note and screenshots): BUG-0201, BUG-0202,
BUG-0203. BUG-0210 and BUG-0213 were taken by `qa-web-portal` during the run.

### Notes

- Every AX5 check ran after setting the size and relaunching the app, twice for the three re-tests and the new bugs.
- PaceCards is shared with onboarding's pace step, which probably shows BUG-0211 at AX5 too; not checked (it needs a
  throwaway member at AX5).
- Around 04:44 the gym's brand colour read `#000000` with no logo (`/auth/resolve-code`), so the sign-in screens were
  grey for a few minutes; by 04:50 the yellow and the logo were back. Another agent was changing DEVGYM's branding;
  it's not an app bug, and nothing was changed here.
- `subflows/sign-in.yaml` can't sign in at AX5: it taps the Password placeholder right after typing the email, and at
  AX5 that spot is under the keyboard (BUG-0214). The ad-hoc AX5 sign-in taps "Welcome back" first.
- Ad-hoc flows are in `.qa-output/ax5-b/flows/` (gitignored). Their misses were selector problems, not the app: the
  Change targets sheet has two "Close" elements (the full-screen backdrop and the X), and the coach chat's last
  message didn't match `You: QA how much protein.*` after Cancel.
- AI requests: 1 (ai-coach flow 02). No meal estimate or meal idea was requested.
- Clean-up: the text size is back to `large`, units are metric, and the profile and plan are as they were at the start.
  No meals or coach chats are left. This run's chat rows (four soft-deleted messages, the "QA Flow channel" and "QA
  Flow approval" channels, the archived "QA Flow notice") were purged from the local database. Three archived "QA R3
  Approval" channels from 2026-12-22 belong to an earlier run and were left alone.
- No shipped flow needed a selector change.
- Can't test on the simulator: real-device performance, the camera, haptics, VoiceOver gestures.
- No secret was printed. Passwords went only through `db/qa/with-fixture-env.sh` and `-e`; Maestro's debug files
  weren't read.
