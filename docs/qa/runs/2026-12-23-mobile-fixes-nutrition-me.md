# Mobile fixes re-test: nutrition, Me, badges and activation — 2026-12-23

## Run 1: mobile RC fix round

- **Build:** `fix/mobile-rc-round@f79abed6` (not merged; Metro on 9005 from the `mobile-fixes` worktree). API on 9001
  from the design worktree (`qa/rc-2026-12-23@3edce5cf`, develop plus QA records).
- **Device:** iPhone 17 Pro simulator ("FitOps UX"), iOS 26.4 (UDID 001BA59B…). The workouts QA agent used the
  other simulator at the same time, signed in as the same fixture member.
- **Who:** `qa-nutrition-calendar`, 2026-12-23 from 20:50 Manila time.
- **Data:** the fixture member as it was. Scenario `clean` was not seeded, because it wipes the member's workout
  history, which the workouts run was using. Today had no meals at the start. The member's plan (Balanced,
  2,310 kcal, 151 g protein) and weight (84 kg) were not changed. Activation used two throwaway members
  (`qa+activate-…@example.com`), each with a member invite link planted in the local DB, removed afterwards.
- **AI requests:** none.

Every re-test was run twice: two app launches, and for the AX5 checks two relaunches at AX5.

### Re-tests

| Check | Result |
|-------|--------|
| BUG-0185: Nutrition, Today shows "Change targets" | fail (BUG-0185): no link on the card, after a fresh sign-in and again after a relaunch. `TodayCard` ignores `action` when it has no `onPress`, and Nutrition passes none |
| BUG-0185: loading state, current pace selected, pace change updates the line, toast "Targets updated · N kcal a day", today's card updates | blocked (BUG-0185) |
| BUG-0185: Yesterday has no link | blocked (BUG-0185): there's no link on any day |
| BUG-0185: change the weight in Me, then reopen: recalculated | blocked (BUG-0185) |
| BUG-0185: restore pace and weight | not needed (nothing was changed) |
| BUG-0186: Quick add 10000 kcal: row and Eat it again chip read "10,000 kcal" | pass |
| BUG-0186: edited to 2310: row and chip read "2,310 kcal"; QA meals deleted | pass |
| BUG-0194: Badges at AX5: Equipped one per row with full names; empty slot "Tap a badge below" | pass |
| BUG-0194: Badges at AX5: categories one per row with full names and progress; tapping opens the detail | pass (the detail's progress row is cut off: BUG-0205) |
| BUG-0194: default size three across | pass |
| BUG-0196: Me at AX5, Badges card one per row | pass |
| BUG-0196: Membership card: title on one line, number under "Membership #", expiry wraps between words | pass |
| BUG-0196: Fitness profile: title wraps, Edit whole and opens Edit profile, every value under its label | pass (Edit profile itself doesn't fit at AX5: BUG-0202) |
| BUG-0196: default size unchanged | pass |
| BUG-0180: activation screen, "password1": "That password is too common…", no length message | pass |
| BUG-0180: 37 "é" (74 bytes) refused on the screen before sending ("Password is too long…"; account not activated) | pass |
| BUG-0180: strong password: "Account activated!"; throwaway member removed | pass |
| Shared `ListRow` at AX5 | fail (BUG-0204): titles show in full but break mid-word beside the trailing value (Train, Recent sessions). Me and Membership don't use `ListRow`; Me's settings rows wrap whole |
| Secure client ids: meal Quick add | pass (6 Quick adds saved and deleted) |
| Secure client ids: workout save | pass, indirectly: the 5 sessions the workouts run saved today through the same bundle have v4 client ids. No workout was saved here, because a session can't be deleted in the app and the cleanup scenario would wipe the workouts run's data |

### Scripted flows

| Flow | Scenario | Result |
|------|----------|--------|
| nutrition-calendar/01-quick-add | none (today was empty) | pass after a flow fix |

Flow fix: `01-quick-add` asserted `Today: 500 of [0-9]+ calories eaten`, and the label now has a thousands separator
("2,310", from the BUG-0186 change), so the regex is now `[0-9,]+`. This is a selector change, not an app bug.

### Found while re-testing (AX5)

| Check | Result |
|-------|--------|
| Me header at AX5: name and badge icons fit | fail (BUG-0201) |
| Edit profile at AX5: header with Save, metric fields | fail (BUG-0202) |
| Membership screen at AX5 | fail (BUG-0203) |
| Train Recent sessions rows and "View all" at AX5 | fail (BUG-0204) |
| Badge detail sheet at AX5: progress value | fail (BUG-0205) |

### Bugs

- Verified fixed: BUG-0180, BUG-0186, BUG-0194, BUG-0196.
- Still open: BUG-0185 (the link that opens the sheet isn't rendered).
- New:
  - BUG-0201 (medium): Me header at AX5, the name is cut at the left edge and the badge icons sit past the right edge.
  - BUG-0202 (high): Edit profile at AX5, Save is off screen and the Target weight field is cut off.
  - BUG-0203 (medium): Membership screen at AX5, words break mid-word and the values run off the right edge.
  - BUG-0204 (medium): `ListRow` with a trailing value at AX5 breaks titles letter by letter; "View all" is off screen.
  - BUG-0205 (medium): Badge detail sheet at AX5, the progress value runs off the right edge.

### Notes

- Cleanup: text size back to the default (Large), no QA meals left, no throwaway members left. The plan and profile
  are as they were at the start.
- Not tested: camera, haptics (the targets save haptic), notifications, HealthKit, real-device performance.
- No secret was printed. Passwords went through `with-fixture-env.sh` and `-e`, console output was masked, and
  Maestro's `commands.json` and `maestro.log` weren't opened.
