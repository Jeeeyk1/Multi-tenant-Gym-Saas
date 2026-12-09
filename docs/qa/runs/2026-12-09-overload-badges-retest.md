# Overload, deload weeks and badges re-test — 2026-12-09

## Run 1: re-test of the PR #77 fixes, and regression

- **Build:** `develop@77e9f94` (detached worktree, debug build)
- **Device:** iPhone 17 Pro simulator, iOS 26.4
- **Who:** `qa-overload-badges` agent

Each check seeds its scenario right before it, then relaunches the app. Ad-hoc flows are in `.qa-output/ob/`.
Accessibility checks use the XCUITest tree (`maestro hierarchy`), not VoiceOver by ear.

### Scripted flows

| Flow | Scenario | Result |
|------|----------|--------|
| `overload-badges/01-silver-streak` | overload-silver-ready | pass (1/1) |

### Re-tested bugs

| Check | Scenario | Bug | Result |
|-------|----------|-----|--------|
| Workout path: no popup over the summary; "New legendary badge · Momentum" on Train after Done, no relaunch (flow 01, then a copy that stops at the popup) | overload-silver-ready (×2) | BUG-0014 | pass (2/2) |
| Meal path: Quick add, no popup over Nutrition; On Target announced on Home after Back, no relaunch | nutrition-bronze-ready | BUG-0014 | pass |
| Meal path: Dialed In announced on Home with "+1 more in your collection" | nutrition-silver-ready | BUG-0014 | pass |
| Badge detail sheet (Momentum earned and equipped, Level Up, Relentless locked), popup and grid: no icon-glyph elements in the accessibility tree | overload-silver-ready | BUG-0016 | pass |
| Badge detail sheet: "Strength · Silver" / "Strength · Bronze" sit clear of the Legendary aura; grid names clear the glow | overload-silver-ready | BUG-0017 | pass |
| A month on the calorie target with protein at 100 g, then 120 g (target 151 g) earns On Target | nutrition-bronze-ready + DB-lowered protein | BUG-0015 | fail (BUG-0015, unchanged 2/2) |

### Exploration (regression)

| Check | Scenario | Result |
|-------|----------|--------|
| Equip from the new-badge popup: Momentum fills the Strength slot; the Me header lists it; its sheet then offers Unequip | overload-silver-ready | pass |
| Equip one per category: equipping Level Up replaces Momentum in Strength | overload-silver-ready | pass |
| Badges screen: earned and locked badges, tiers, "4 of 8 weeks" progress on Relentless | overload-silver-ready | pass |
| Deload: mark last week asks first; Level Up awarded and its popup shows; the card then says "Next deload available from December 28" with no buttons | deload-unlocks-bronze | pass |
| Deload limit: with a deload 2 weeks ago the card offers no buttons and says "Next deload available from December 21" | deload-recent | pass |
| Deload: mark this week; card reads "This week is a deload week. Your overload streak is paused this week."; Undo removes the row and brings both buttons back | overload-bronze-ready | pass |
| Train empty states and the Me Membership card read without icon glyphs | deload-recent, overload-silver-ready | fail (BUG-0031) |
| Overload celebration, deload calendar shading, streak resets and Gold | — | not tested (out of this round's focus; passed on 2026-12-08) |
| Earned nutrition badges kept after a missed month | — | not tested (needs a month of history after the badge; scenarios wipe badges) |
| Haptics, notifications, HealthKit, camera, real-device performance | — | not tested (simulator) |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0031 | low | Train empty states and the Me Membership card: VoiceOver reads icon glyphs |

BUG-0014, BUG-0016 and BUG-0017 are now fixed (PR #77). BUG-0015 is still open, with a note that it's unchanged.

### Notes

- The On Target sheet now says "1 consistent month of hitting your calorie and protein targets", so the app copy
  follows the code; §5 of the feature notes still says calories only. Product still needs to decide BUG-0015.
- Copy, not filed: Level Up's rule line ("A week where every muscle group you trained beat last time") nearly
  repeats the explanation under it ("A week counts when every muscle group you trained beat last time. …").
- Flow notes, for ad-hoc flows: the Me entry to Badges is labelled "Equipped: … See all badges" (match
  `.*See all badges`); the Strength slot label becomes "Strength: <badge>" once equipped; Nutrition is a pushed
  screen, so go back with "Back" rather than the Home tab; badge cells are "<name>, earned|equipped|locked…";
  `scrollUntilVisible` with the default 100% visibility misses cells with flames, so use 50%; tapping "Bottom sheet
  backdrop" hits the sheet (its centre is under it), so tap the top of the screen to close a sheet.
- Test data: some checks lowered scenario meals' protein directly in the local DB. The fixture member was left on
  scenario `clean`, and the ad-hoc "QA badge meal" meals were deleted.
