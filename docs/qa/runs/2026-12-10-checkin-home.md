# Check-in, presence and Home test runs — 2026-12-10

## Run 1: first run

- **Build:** `test/qa-new-areas@4710331` (latest develop plus the new QA agent files; no app changes)
- **Device:** iPhone 17 Pro simulator, iOS 26.4 (Metro on 9005, API on 9001 from this worktree)
- **Who:** `qa-checkin-home` agent, 2026-12-10 between 19:50 and 21:40 Manila time

First run for this area, so the flows are new: `01-home-and-qr`, `02-self-check-in-and-out`, `03-staff-check-in`
and `04-whos-here-visibility` in `apps/mobile/.maestro/checkin-home/`, with `scripts/checkin-qa.js` for staff
check-ins, check-outs and resetting visibility, and a new subflow `subflows/open-checkin.yaml`. All four passed
together (5 min 39 s).

Accounts: the fixture member and staff (flows and API checks), the owner (registering, suspending and removing
throwaway members), and three throwaway members (`qa+chexp`, `qa+chsus`, `qa+chsoon` at example.com). Their invite
tokens were planted in the local database and activated through the API; onboarding was marked done in the
database; expired status and plans were set in the database. All three were removed through the owner API at the
end. The fixture member ends checked out, hidden from Who's here, and on scenario `clean`.

| Check | Result |
|-------|--------|
| Flow 01: Home greeting and cards; Check in tab; Show my QR with MBR-DEV001 | pass |
| Flow 02: tap only nudges the slider; slide checks in; Home row; hold to check out | pass |
| Flow 03: staff scan the QR → member sees checked in on Check in and Home; staff check out → Not checked in | pass |
| Flow 04: hidden member counted privately; switch on lists "Dev Member"; off hides again (API agrees) | pass |
| Second check-in refused (self, staff QR) | pass (409 ALREADY_CHECKED_IN) |
| Five simultaneous check-ins | pass (one 201, four 409, one open row) |
| Unknown QR, another gym's member's QR, member calling another gym | pass (404, 404, 403) |
| Member calling staff check-in endpoints or checking out someone else | pass (403) |
| Check-in by staff while the Check in screen is open | pass for the flow (409 handled with "You're already checked in"); fail (BUG-0068: Here now 0) |
| Expired member: API refuses self and staff check-in | pass |
| Suspended member: API refuses staff check-in; sign-in refused | pass |
| Expired member (with a plan): Check in shows "Your membership has ended"; Membership shows "Expired 9 days ago" | pass |
| Member suspended while signed in: slide → "Your membership isn't active" | pass |
| Expired member with no plan: Home | fail (BUG-0046, cause found: render error in MembershipCard) |
| Active member with no plan, 3 days left: Home | fail (BUG-0046, twice) |
| Expired member: chat refused | pass (MEMBERSHIP_NOT_ACTIVE) |
| Expired member: AI coach | fail (BUG-0065, twice) |
| Who's here: other member hidden vs visible; staff list | pass |
| Who's here count readable | fail (BUG-0067, twice) |
| Who's here and Membership back button | fail (BUG-0069) |
| VoiceOver labels: slide and hold controls | pass (hierarchy) |
| VoiceOver labels: visibility switch, icons | fail (BUG-0070) |
| Greeting: evening (7:56 pm) | pass |
| Greeting: after 9 pm | fail (BUG-0071) |
| Home after staff check-out | fail (BUG-0066, twice) |
| Home pull to refresh picks up a staff check-in | pass |
| Today card matches Nutrition | pass |
| Weight card, AI coach row | pass |
| Membership card on Home 3 days before expiry (member with a plan) | pass |
| Membership screen: plan, number, expiry, days left | pass |
| Membership screen: renewal history | fail (BUG-0072) |
| Recent visits | fail (BUG-0073) |
| Not-yet-started membership | not tested (no start date in the data model) |
| Home loading and error states, slow API | not tested (shared API) |
| Real QR scan, push reminders, location, haptics | not tested (simulator) |

### Bugs found

| Id | Severity | Title |
|----|----------|-------|
| BUG-0065 | medium | Expired member can still use the AI coach: the API answers their messages |
| BUG-0066 | medium | Home keeps showing 'Checked in' (and the Check in tab dot) after staff check the member out |
| BUG-0067 | medium | Who's here: the big member count is clipped and can't be read |
| BUG-0068 | low | Check in: 'Here now' says 0 while the member is checked in, after a check-in made elsewhere |
| BUG-0069 | low | Who's here and Membership: the back button reads '(tabs)' |
| BUG-0070 | low | Check in, Who's here and Membership: unlabelled switch and icon glyphs for VoiceOver |
| BUG-0071 | low | Home greeting after 9 pm says 'LATE SESSION?' in capitals instead of the spec's 'Still grinding, <name>?' |
| BUG-0072 | low | Membership: renewal history shows '₱1500' unformatted and the raw method 'via CASH' |
| BUG-0073 | low | Check in, Recent visits: long visits read as '570 min', and auto check-outs look like real visits |

Updated: BUG-0046 (notes and screenshots). The blank screen is a render error in `MembershipCard`
(`member.plan.name` when the member has no plan). It also hits active members with no plan in their last 7 days.

### Notes

- Flow fixes while writing them: a tab tap right after sign-in is sometimes swallowed, so `open-checkin.yaml`
  retries; the slider is dragged by coordinates (11% → 96% at 30% height) because only the knob takes the pan; the
  Who's here switch has no label, so flow 04 taps it by its value (`[01]`) to the right of "Show me in this list";
  `scrollUntilVisible` hangs on Home while the elapsed timer ticks, so flow 04 scrolls once.
- The API allows 10 sign-ins a minute per address. The flows' script signs in once per account per step; running
  flows back to back with other QA runs can still hit 429, so wait a minute and run again.
- Staff manual check-in (`MANUAL_STAFF`) refuses the fixture member's id ("memberId must be a UUID"): the seeded ids
  aren't v4 UUIDs. Real members are fine; the flows use the staff QR scan instead.
- While checked in, every Maestro step on Home and Check in waits for the ticking timer, so those flows are slow.
- The owner API registers a member with an expiry date already in the past as ACTIVE (status changes only when
  the expiry job runs). Check-in still refuses it.
- The testing earned the fixture member the Night Owl badge (10 check-ins after 8 pm); `clean` doesn't remove it.
- A new throwaway member gets the "Founding Member" badge popup on first sign-in. Outside this area; for
  `qa-overload-badges` to judge.
- The Membership screen's error text says "Pull to refresh", but the screen has no pull to refresh. Not filed: the
  error state couldn't be produced without stopping the shared API.
