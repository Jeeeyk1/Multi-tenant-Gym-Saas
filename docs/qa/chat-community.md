# Community chat, channels and announcements — test catalogue

General and the other community channels (browsing, joining, approval requests, leaving), sending and reading
messages, unread counts, the community rules, reporting and blocking, gym isolation, and announcements. Specs:
`docs/00-product/member-app-feature-notes.md` §1, `docs/00-product/core-flows.md` §10 and §11,
`docs/02-domains/community-chat.md` and `docs/02-domains/announcements.md`.

How each check is tested: **flow** means a Maestro flow in `apps/mobile/.maestro/chat-community/`, **explore**
means exploratory testing by `qa-chat-community`, and **phone** means a manual check on a real device.

Latest results are from `qa/rc-2026-12-23@f0eaf9e` (2026-12-23, release-candidate regression,
`runs/2026-12-23-chat-community.md`) for the flow rows and every row marked (2026-12-23); the UX round section and
the rows without a date keep their result from earlier runs (`qa/port-94@b0102bc` on 2026-12-12, `ux/round-1@4185c1b`
and `fix/qa-round-3@0f6a17d` on 2026-12-11, `test/qa-new-areas@4710331` on 2026-12-10).

## Messages

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CC-M01 | Send a message in General; it shows at once and after a relaunch | flow 01 | pass (2026-12-23) |
| CC-M02 | Empty or whitespace-only text can't be sent from the app | explore | pass (Send stays disabled) (2026-12-23) |
| CC-M03 | The API refuses a whitespace-only message (REST and socket) | explore | pass (2026-12-23) |
| CC-M04 | A long message (several lines) sends and wraps; the composer grows | explore | pass (2026-12-23) |
| CC-M05 | Emoji and links send and show as typed | explore | pass (links aren't tappable, not in the spec) (2026-12-23) |
| CC-M06 | Several messages sent quickly all arrive once, in order | explore | pass (2026-12-23) |
| CC-M07 | Opening a channel or sending shows the newest message in full above the message box | explore | pass |
| CC-M08 | Scrolling up loads older messages (history is paginated) | explore | pass (2026-12-23: back past 216 newer messages) |
| CC-M09 | A member can delete their own message; others see it live | explore | pass (2026-12-23) |
| CC-M10 | Deleted messages read "This message was deleted" in the sender's place | explore | pass (2026-12-23) |
| CC-M11 | Another person's message arrives live over the WebSocket and is still there after a relaunch | explore | pass (2026-12-23) |
| CC-M12 | Unread count on the Chat tab after messages arrive; opening the channel clears it | explore | pass (2026-12-23; the count updates on focus or pull to refresh, not live; blocked senders aren't counted) |
| CC-M13 | Message limits: 4,000 characters in the API, 1,000 in the app's box | explore | pass (2026-12-23: API) |
| CC-M14 | A refused send (rate limit, 30 a minute) shows a plain toast and keeps the text in the box | explore | pass (2026-12-23) |
| CC-M15 | A message to a channel archived or left while it was open isn't posted; a plain toast says why and the text stays | explore | pass (2026-12-23) |

## Channels

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CC-C01 | Browse channels lists channels the member isn't in; Join opens the channel; post; Leave from Channel options | flow 02 | pass (2026-12-23) |
| CC-C02 | A channel that needs approval: Request to join, Cancel request, request again; "Waiting for approval" on the Chat tab | flow 05 (request and cancel), explore | pass (2026-12-23) |
| CC-C03 | Staff approve the request; the channel moves to the member's list (on returning to Chat, no pull needed) | explore | pass (2026-12-23) |
| CC-C04 | An archived channel disappears for members (list 200 without it, history 404); opening it from a stale list says "This channel is no longer available." | explore | pass |
| CC-C05 | Channel order: General first, then the others by name | explore | pass (2026-12-23) |
| CC-C06 | General has no Channel options and can't be left | explore | pass |
| CC-C07 | A channel created by staff shows in Browse channels | explore | pass |
| CC-C08 | Every gym has one General | explore | pass (unique index; old one archived) |
| CC-C09 | Staff-only channels | not tested | not in the spec (every active channel is visible to members) |

## Staff view

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CC-T01 | Staff open Community chat from More → Chat, with the long-press hint | flow 06 | pass (2026-12-23) |
| CC-T02 | Staff post in General; the message shows in the open chat | flow 06 | pass (2026-12-23) |
| CC-T03 | Staff delete a message with a long press: "Message deleted", and it's gone after reopening | flow 06 | pass (2026-12-23) |
| CC-T04 | The deleted message changes in the open chat without reopening | flow 06 (optional step), explore | pass (2026-12-23) |
| CC-T05 | Another person's message arrives live, and a socket delete changes it live, in the member's open chat | explore | pass (2026-12-23) |
| CC-T06 | Staff removing a reported message from the reports queue changes it live in open chats | explore | pass (2026-12-23) |

## Safety

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CC-S01 | Community rules show before a member's first post; accepting sends the message | flow 01, explore | pass (2026-12-12; the member had already accepted on 2026-12-23) |
| CC-S02 | The rules and Channel options sheets aren't covered by the keyboard | explore | pass |
| CC-S08 | The message actions sheet (long press) isn't covered by the keyboard | explore | pass (2026-12-23) |
| CC-S03 | Report a message: reasons, confirmation, staff see it in the reports queue with the reporter | flow 03 | pass (2026-12-23) |
| CC-S04 | Reporting your own message or blocking yourself is refused (API) | explore | pass (2026-12-23) |
| CC-S05 | Block a user: their messages disappear at once, stay hidden live and after a relaunch | flow 03, explore | pass (2026-12-23) |
| CC-S06 | Blocked people lists them; Unblock brings their messages back | flow 03 | pass (2026-12-23) |
| CC-S07 | A member can't moderate: delete others' messages, read or resolve reports, archive, approve (API) | explore | pass (2026-12-23: 403 for each, socket delete too) |

## Isolation

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CC-I01 | Another gym's channels, messages and announcements can't be read or posted to by REST (as the gym or under the member's own gym) | explore | pass (2026-12-23) |
| CC-I02 | Another gym's conversation can't be joined or posted to over the socket | explore | pass (2026-12-23) |

## Announcements

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CC-A01 | Announcements opens from the Chat tab; a new announcement is listed and opens with its text and author | flow 04 | pass (2026-12-23) |
| CC-A02 | Pinned announcements come first under Pinned, the rest under Latest | explore | pass (2026-12-23) |
| CC-A03 | Each announcement shows how long ago it was posted | explore | pass (2026-12-23) |
| CC-A04 | A read announcement stays read after a refresh or relaunch | explore | pass (2026-12-23) |
| CC-A05 | An announcement published while the member is on the screen appears on pull to refresh | explore | pass (2026-12-23; not live, the spec doesn't ask for live) |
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

## Can't test on the simulator

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| CC-P01 | The "You're in!" push after a join request is approved, and tapping it opens the channel | phone | not tested (push) |
| CC-P02 | The chat reconnects after the phone sleeps or the network drops, and catches up | phone | not tested (real-device background and reconnect) |
