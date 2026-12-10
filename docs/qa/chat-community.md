# Community chat — test catalogue

General and the other channels, community rules, sending, reporting, blocking, browsing, joining, requesting and
leaving channels, and the staff chat view. Specs: `docs/00-product/member-app-feature-notes.md` §1 and
`docs/02-domains/community-chat.md`.

How each check is tested: **flow** means a Maestro flow in `apps/mobile/.maestro/chat-community/`, **explore**
means exploratory testing by `qa-chat-community`, and **phone** means a manual check on a real device.

Run `pnpm exec tsx db/qa/chat-reset.ts` before the flows.

Latest results are from `test/qa-auth-chat` (2026-12-10, `runs/2026-12-10-chat-community.md`, Run 1).

## Rules and sending

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CC-M01 | General shows the seeded messages from other members | flow 01 | pass |
| CC-M02 | The first post asks for the community rules; Accept and continue sends what was typed | flow 01 | pass (with the API fix in this branch; run log, bug 1) |
| CC-M03 | The rules sheet's button is reachable while the keyboard is up | explore | fail (run log, bug 2) |
| CC-M04 | The next post goes straight through | flow 01 | pass |
| CC-M05 | A message the server refuses shows an error | explore | fail (run log, bug 3) |
| CC-M06 | Empty, 1,000 characters, emoji, API stopped, live delivery to a second device | explore | not tested (not run yet) |

## Report and block

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CC-R01 | Long press on another member's message offers Report message and Block | flow 02 | pass |
| CC-R02 | Report with a reason shows "Thanks for reporting. Gym staff will review it." | flow 02 | pass (the toast was missed in 2 of 6 runs; the report was saved each time) |
| CC-R03 | Your own messages have no report or block menu | flow 02 | pass |
| CC-B01 | Block asks to confirm, hides their messages and shows "Blocked <name>" | flow 03 | pass |
| CC-B02 | Me → Blocked people lists them; Unblock empties the list | flow 03 | pass |
| CC-B03 | After unblocking, their messages show again in General | flow 03 | pass |
| CC-B04 | Undo on the Blocked toast; replies quoting a blocked person | explore | not tested (not run yet) |

## Channels

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CC-C01 | Browse channels lists channels the member isn't in, with "Staff approve new members" where it applies | flow 04 | pass |
| CC-C02 | Request to join, then Cancel request | flow 04 | pass |
| CC-C03 | Join an open channel opens it; Channel options → Leave channel | flow 04 | pass |
| CC-C04 | Approved and declined requests ("Request again"), archived channels, General can't be left, unread counts | explore | not tested (not run yet) |

## Staff view

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CC-S01 | More → Chat shows Community chat with every channel as a chip | flow 05 | pass |
| CC-S02 | Staff post, then delete a message: "Message deleted", and the bubble reads "This message was deleted" | flow 05 | pass after reopening; the live update was missed once in 2 runs (run log, bug 4) |
