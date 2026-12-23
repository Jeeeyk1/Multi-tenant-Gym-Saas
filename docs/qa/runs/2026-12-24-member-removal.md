# API: member sessions end with the membership (BUG-0230) — 2026-12-24

## Run 1

- **Build:** `fix/member-removal-access@b16dcb55`, API on 9031 with `TZ=UTC`, against the shared local database
  (the script checked that the owner's token from 9031 names the same DEVGYM id as the database).
- **How:** API only (HTTP and socket.io `/chat`), from a script in `.qa-output/web/` (gitignored), run through
  `db/qa/with-fixture-env.sh`. No browser.
- **Who:** `qa-web-portal` agent.
- **Test data:** 12 throwaway members (`qa+mr-<case><run>-<random>@example.com`, "QA MR …"), two per case. Each was
  registered by the fixture owner with `POST /gyms/:gymId/members`, then activated with `POST /auth/activate`: the
  emailed link's stored hash was pointed at a token the script generated, so the real activation route set a random
  password. For the trainer case, the owner invited the same email as `TRAINER` (`POST /gyms/:gymId/staff`) and the
  invitation was accepted the same way (`POST /auth/staff-invite/accept`). Each member accepted the community rules.
  The only direct database writes beyond that were the expiry dates in case 5.
- **Clean-up:** every QA member's messages, staff invitation, staff record, membership and user were deleted. Checked
  afterwards: no `qa+mr-*` or "QA MR" users, invitations or QA messages left, and no orphaned memberships.
- **Secrets:** passwords and tokens stayed inside the script and were never printed or logged.

Each check ran twice (runs #1 and #2, a new member each time).

| # | Case | Check | Result |
|---|------|-------|--------|
| 1 | Removed by staff | Before removal: 8 routes 200, socket connects and joins General | pass ×2 |
| 1 | Removed by staff | `DELETE /members/:id` 200; the open socket is closed by the server straight away | pass ×2 |
| 1 | Removed by staff | Old access token on channels, announcements, leaderboard, `badges/my`, `members/me`, `checkins/active-public`, General's messages and the member's food logs: 401 `SESSION_ENDED` | pass ×2 |
| 1 | Removed by staff | `POST` a General message: 401 `SESSION_ENDED` | pass ×2 |
| 1 | Removed by staff | Refresh with the old refresh token: 401 `TOKEN_INVALID` | pass ×2 |
| 1 | Removed by staff | New socket connect: `error UNAUTHORIZED`, then disconnected | pass ×2 |
| 2 | Suspended | Suspend 200; open socket closed; same 8 GETs 401 `SESSION_ENDED`; post 401; refresh 401; new socket refused | pass ×2 |
| 2 | Suspended | Sign-in while suspended: 403 `MEMBERSHIP_SUSPENDED` | pass ×2 |
| 2 | Reactivated | Reactivate 200; fresh sign-in 200; the 8 routes 200; socket connects and joins General | pass ×2 |
| 3 | Self delete | `POST /members/me/delete-account` 200 (`loginDeleted: true`); open socket closed | pass ×2 |
| 3 | Self delete | Same token afterwards: 8 GETs 401 `SESSION_ENDED`, post 401, refresh 401, new socket refused | pass ×2 |
| 3 | Self delete | Sign-in afterwards: 401 `INVALID_CREDENTIALS` | pass ×2 |
| 4 | Trainer who is a member | Invite accepted by the existing member account; token roles `TRAINER, MEMBER` | pass ×2 |
| 4 | Trainer who is a member | After suspending the membership, the old token: channels 200, announcements 200, socket connects and joins General | pass ×2 |
| 4 | Trainer who is a member | Fresh sign-in gives a `TRAINER`-only token; channels 200 | pass ×2 |
| 5 | Expired | Expiry yesterday (run #1 status left `ACTIVE`, run #2 status `EXPIRED`): old token channels and announcements 200; sign-in 200; fresh token channels and announcements 200; socket connects | pass ×2 |
| 6 | Regression, active member | 8 routes 200; `POST` message 201; socket join and `message.send` ok; refresh 200 | pass ×2 |
| 6 | Regression, fixture staff | Owner and staff: members, channels, announcements, `checkins/active` 200, socket ok. Trainer: channels, announcements 200, socket ok | pass ×2 |

**Result:** 100 of 100 checks passed. No new bugs.

### Notes

- In every removal, suspension and deletion the server closed the open socket at once, so the guard's other path (a
  socket that missed the close is refused on its next event with `SESSION_ENDED` and then closed) was not reached
  live. It is covered by `socket-session.guard.spec.ts`.
- A first pass of the script picked an archived "General (old …)" channel and got 404 `CONVERSATION_NOT_FOUND` for
  members on it. That was the script's mistake (staff can still open archived channels, members can't), not an app
  bug. Run 1 above uses the active General.
- Sign-ins hit the per-IP limit (10 a minute) three times; the script waited a minute and went on.

## Run 2

- **Build:** `fix/member-removal-access@c7c035cb` (adds the staff check and the socket re-check), API on 9031 with
  `TZ=UTC`, the same shared local database (checked the same way as in Run 1).
- **How and who:** the same script, run once through `db/qa/with-fixture-env.sh`, by the `qa-web-portal` agent.
- **Test data:** 23 throwaway accounts (`qa+mr-*`, "QA MR …"): the Run 1 set again, one target member whose details
  the staff cases read, 6 staff-only logins invited by the owner as `STAFF` and accepted through
  `POST /auth/staff-invite/accept` with a random password, and 2 members who were then invited as `TRAINER`. The direct
  database writes were the invitation and activation link hashes (as in Run 1), the expiry dates and
  `users.is_active = false` for the deactivated-login case.
- **Clean-up:** the script removed the members. It failed on the 6 staff-only logins (a bug in the script's own
  clean-up, now fixed), so they were deleted by hand: their staff invitations, staff records and users. Checked
  afterwards: no `qa+mr-*` or "QA MR" users or invitations, no QA messages, and no orphaned staff or membership rows.
- **Secrets:** none printed. Tokens and passwords stayed inside the script, and the saved output was checked for tokens.

**The Run 1 set again:** all 100 checks passed, so nothing regressed.

**New cases, each run twice:**

| # | Case | Check | Result |
|---|------|-------|--------|
| 7 | Staff deactivated | Before: a member's details, the members list and channels 200; socket joins General | pass ×2 |
| 7 | Staff deactivated | `DELETE /staff/:id` 204; the open socket is closed by the server | pass ×2 |
| 7 | Staff deactivated | Old token: a member's details, the members list and channels 401 `SESSION_ENDED`; refresh 401 `TOKEN_INVALID`; new socket refused (`UNAUTHORIZED`) | pass ×2 |
| 8 | Last role removed | `DELETE /staff/:id/roles/:roleId` 204; the staff record is still active with no roles | pass ×2 |
| 8 | Last role removed | Old token: the same 3 routes 401 `SESSION_ENDED`; refresh 401; new socket refused | pass ×2 |
| 9 | Deactivated trainer who is a member | Token roles `TRAINER, MEMBER`; staff routes 200; socket joins General | pass ×2 |
| 9 | Deactivated trainer who is a member | Staff deactivation 204; open socket closed; old token 401 `SESSION_ENDED` on the 3 routes; refresh 401; new socket refused | pass ×2 |
| 9 | Deactivated trainer who is a member | Fresh sign-in: `MEMBER`-only token; the 8 member routes 200; another member's details 403 `PERMISSION_DENIED` | pass ×2 |
| 10 | Login deactivated (`users.is_active = false`) | Member token: channels, `members/me`, announcements 401 `SESSION_ENDED`. Staff token: channels, the members list and a member's details 401 `SESSION_ENDED` | pass ×2 |
| 10 | Login deactivated | For each token, the open socket (no close sent) answers its next event with `SESSION_ENDED` and is closed; a new socket is refused | pass ×2 |
| 11 | Regression | Fixture owner, staff and trainer routes and sockets work; expired members (cases 5 and 6 of the Run 1 set) are unaffected | pass ×2 |

**Result:** 166 of 166 checks passed (100 from the Run 1 set, 66 new). No new bugs.

### Notes

- Case 10 is the first time the socket re-check path ran live (a socket that never got a close). It worked for both a
  member token and a staff token.
- Sign-ins hit the per-IP limit four times; the script waited a minute each time.
