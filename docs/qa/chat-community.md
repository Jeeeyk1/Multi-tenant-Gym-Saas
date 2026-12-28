# Community chat, channels and announcements — test catalogue

General and the other community channels (browsing, joining, approval requests, leaving), sending and reading
messages, unread counts, the community rules, reporting and blocking, gym isolation, and announcements. Specs:
`docs/00-product/member-app-feature-notes.md` §1, `docs/00-product/core-flows.md` §10 and §11,
`docs/02-domains/community-chat.md` and `docs/02-domains/announcements.md`.

How each check is tested: **flow** means a Maestro flow in `apps/mobile/.maestro/chat-community/`, **explore**
means exploratory testing by `qa-chat-community`, and **phone** means a manual check on a real device.

Rows marked "73fda938" are from `fix/app-session-end@73fda938` (2026-12-28, flows 01 and 03 as regression in `runs/2026-12-28-session-end.md`, not merged). Rows marked "2026-12-24" are from `fix/mobile-rc-round@ae5524aa` (2026-12-24, final AX5 sweep pass on simulator B in `runs/2026-12-24-mobile-ax5-sweep-b.md`, not merged). Rows marked "88c03d0e" are from `fix/mobile-rc-round@88c03d0e` (2026-12-24, re-check of the last mobile fixes on simulator B in `runs/2026-12-24-mobile-recheck-b.md`, not merged). Rows marked "bef74f44" are from `fix/mobile-rc-round@bef74f44` (2026-12-24, second re-check of the last mobile fixes on simulator B in `runs/2026-12-24-mobile-recheck-b2.md`, not merged). Rows marked "663cd1b5" are from `fix/mobile-rc-round@663cd1b5` (2026-12-28, final mobile check B on simulator 001BA59B in `runs/2026-12-28-mobile-final-b.md`, not merged).

Latest results are from `qa/port-94@b0102bc` (2026-12-12, `runs/2026-12-12-port-94-retest.md`) for the flow rows
and the live-chat rows re-tested there, including flows 05 and 06 ported from PR #94; the UX round section is from `ux/round-1@4185c1b` (Run 2 in
`runs/2026-12-11-chat-community.md`); other rows keep their result from `fix/qa-round-3@0f6a17d` (Run 1) or
`test/qa-new-areas@4710331` (2026-12-10).

NEW-1 from the first port-94 run was filed as BUG-0134 (the socket's `join` right after connecting was refused as
`TOKEN_EXPIRED`, so open chats got nothing live). It is fixed on `qa/port-94` (not merged yet).

## Messages

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CC-M01 | Send a message in General; it shows at once and after a relaunch | flow 01 | pass (73fda938, 2026-12-28) |
| CC-M02 | Empty or whitespace-only text can't be sent from the app | explore | pass (Send stays disabled) |
| CC-M03 | The API refuses a whitespace-only message | explore | pass |
| CC-M04 | A long message (several lines) sends and wraps | explore | pass |
| CC-M05 | Emoji and links send and show as typed | explore | pass (links aren't tappable, not in the spec) |
| CC-M06 | Several messages sent quickly all arrive once, in order | explore | pass |
| CC-M07 | Opening a channel or sending shows the newest message in full above the message box | explore | pass |
| CC-M08 | Scrolling up loads older messages (history is paginated) | explore | pass (60 messages, several in the same millisecond) |
| CC-M09 | A member can delete their own message; others see it live | explore | pass |
| CC-M10 | Deleted messages read "This message was deleted" in the sender's place | explore | pass |
| CC-M11 | Another person's message arrives live over the WebSocket and is still there after a relaunch | explore | pass (General: the trainer's socket message and its delete arrived live, 2 of 2) |
| CC-M12 | Unread count on the Chat tab after messages arrive; opening the channel clears it | explore | pass (the count updates on focus or pull to refresh, not live) |
| CC-M13 | Message limits: 4,000 characters in the API, 1,000 in the app's box | explore | pass |
| CC-M14 | A refused send (rate limit, 30 a minute) shows a plain toast and keeps the text in the box | explore | pass ("You're sending messages too quickly…"; BUG-0133 fixed on the branch) |

## Channels

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CC-C01 | Browse channels lists channels the member isn't in; Join opens the channel; post; Leave from Channel options | flow 02 | pass (bef74f44, 2026-12-24) |
| CC-C02 | A channel that needs approval: Request to join, Cancel request, request again; "Waiting for approval" on the Chat tab | flow 05 (request and cancel), explore | pass (bef74f44, 2026-12-24) |
| CC-C03 | Staff approve the request; the channel moves to the member's list after a refresh | explore | pass |
| CC-C04 | An archived channel disappears for members (list 200 without it, history 404); opening it from a stale list says "This channel is no longer available." | explore | pass |
| CC-C05 | Channel order: General first, then the others by name | explore | pass |
| CC-C06 | General has no Channel options and can't be left | explore | pass |
| CC-C07 | A channel created by staff shows in Browse channels | explore | pass |
| CC-C08 | Every gym has one General | explore | pass (unique index; old one archived) |
| CC-C09 | Staff-only channels | not tested | not in the spec (every active channel is visible to members) |

## Staff view

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CC-T01 | Staff open Community chat from More → Chat, with the long-press hint | flow 06 | pass (bef74f44, 2026-12-24) |
| CC-T02 | Staff post in General; the message shows in the open chat | flow 06 | pass (bef74f44, 2026-12-24) |
| CC-T03 | Staff delete a message with a long press: "Message deleted", and it's gone after reopening | flow 06 | pass (bef74f44, 2026-12-24) |
| CC-T04 | The deleted message changes in the open chat without reopening | flow 06 (optional step), explore | pass (a staff REST delete changed the member's open chat live, 2 of 2; BUG-0132 fixed on the branch) |
| CC-T05 | Another person's message arrives live, and a socket delete changes it live, in the member's open chat | explore | pass (BUG-0134 fixed on the branch) |

## Safety

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CC-S01 | Community rules show before a member's first post; accepting sends the message | flow 01, explore | fail in General (BUG-0094: the sheet shows but the message isn't sent) |
| CC-S02 | The rules and Channel options sheets aren't covered by the keyboard | explore | pass |
| CC-S08 | The message actions sheet (long press) isn't covered by the keyboard | explore | fail (BUG-0095) |
| CC-S03 | Report a message: reasons, confirmation, staff see it in the reports queue with the reporter | flow 03 | pass (73fda938, 2026-12-28) |
| CC-S04 | Reporting your own message or blocking yourself is refused (API) | explore | pass (422 CANNOT_REPORT_OWN / CANNOT_BLOCK_SELF) |
| CC-S05 | Block a user: their messages disappear at once, stay hidden live and after a relaunch | flow 03, explore | pass (73fda938, 2026-12-28) |
| CC-S06 | Blocked people lists them; Unblock brings their messages back | flow 03 | pass (73fda938, 2026-12-28) |
| CC-S07 | A member can't moderate: delete others' messages, read or resolve reports, archive, approve (API) | explore | pass (403 for each) |

## Isolation

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CC-I01 | Another gym's channels, messages and announcements can't be read or posted to by REST (as the gym or under the member's own gym) | explore | pass (403 GYM_ACCESS_DENIED / 404 CONVERSATION_NOT_FOUND) |
| CC-I02 | Another gym's conversation can't be joined or posted to over the socket | explore | pass (CONVERSATION_NOT_FOUND) |

## Announcements

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CC-A01 | Announcements opens from the Chat tab; a new announcement is listed and opens with its text and author | flow 04 | pass (bef74f44, 2026-12-24, in the full folder run) |
| CC-A02 | Pinned announcements come first under Pinned, the rest under Latest | explore | pass |
| CC-A03 | Each announcement shows how long ago it was posted | explore | pass |
| CC-A04 | A read announcement stays read after a refresh or relaunch | explore | pass |
| CC-A05 | An announcement published while the member is on the screen appears on pull to refresh | explore | pass (not live; the spec doesn't ask for live) |
| CC-A06 | The screen has a way back | explore | pass (Back, titled Announcements) |

## Accessibility

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CC-X01 | Send, Close and icon-only controls have labels; icon glyphs aren't read | explore | pass (hierarchy only) |
| CC-X02 | Channel rows are read with their member count and unread count | explore | pass ("General, 6 members, 2 unread") |

## UX round (2026-12-11)

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CC-U01 | Announcements row at the top of Chat with "N new" and a badge; cleared after reading; no megaphone in the header | explore | pass |
| CC-U02 | Chat, Announcements, General, Browse channels, Blocked people in light mode and at XXL text | explore | pass |
| CC-U03 | Chat list keeps its position after coming back to the tab | explore | fail (BUG-0112) |
| CC-U04 | Chat tab at AX5 (after a relaunch): row titles whole | explore | pass (BUG-0212 fixed, bef74f44, 2026-12-24, twice: "Announcements" full size on one line, "News from your gym" under it; icons and chevrons hidden at AX5) |
| CC-U05 | General, Browse channels and Announcements at AX5: words whole, composer reachable | explore | pass (ae5524aa, 2026-12-24) |
| CC-U06 | Chat tab at the default size after the AX5 sweep looks as before | explore | pass (bef74f44, 2026-12-24: icons and chevrons as before) |
| CC-U07 | Chat tab at AX5: tapping Announcements, General and Browse channels opens each | explore | pass (bef74f44, 2026-12-24) |
| CC-U08 | Chat tab at AX5: the unread count badge on a channel row is readable | explore | pass (BUG-0236 fixed; 663cd1b5, 2026-12-28, twice: "1" whole in General's badge after a trainer post, deleted afterwards; label "General, 29 members, 1 unread") |

## Can't test on the simulator

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CC-P01 | The "You're in!" push after a join request is approved, and tapping it opens the channel | phone | not tested (push) |
| CC-P02 | The chat reconnects after the phone sleeps or the network drops, and catches up | phone | not tested (real-device background and reconnect) |
