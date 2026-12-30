# Staff & RBAC Domain

## Purpose

This domain manages:

- staff assignment to gyms
- role-based access control (RBAC)
- permission enforcement across the system

It defines **who can do what** inside a gym.

Gyms are set up very differently: a solo owner who does everything, an owner with a front desk, staff who
also coach, gyms with no coach at all, and occasionally a full team. Roles are designed so every one of those
works: nothing assumes a role exists in a gym, and one person can hold several roles.

---

## Staff

A staff member is a user assigned to a gym (`gym_staff`). A user can be staff in several gyms with
different roles in each, and can also be a **member** of the same gym (see "Staff who are also members").

Staff are invited with `POST /gyms/:gymId/staff` (`staff.manage`, so Owner only). The invite can carry the
`role` (`OWNER`, `STAFF` or `TRAINER`). Only an owner can make someone an owner, and nobody can change their own
roles. Roles can also be added or removed later (`POST/DELETE /gyms/:gymId/staff/:staffId/roles`). Invites and
role changes are logged with who made them.

### Invitations need accepting

An invite does not make anyone staff. It creates a pending **staff invitation** (`staff_invitations`, migration
0075) and emails the person a link (`WEB_URL/staff-invite/accept?token=…`, 7 days, one use). They become staff,
with the invited role, only when they accept. The flow is the same whether or not the email already has a FitOps
account, so an invite never tells the gym who has one:

- The invite response is the same shape and status code either way (`invitationId`, `status: PENDING`,
  `expiresAt`, `emailSent`). The API doesn't even look up the account when inviting.
- Until the person accepts, the gym sees only what the inviter typed (email, name, phone, role) as an
  "Invite pending" row (or "Invite expired" once the link has run out). Never the name or phone stored on an
  account, or whether it has a password. No `gym_staff` row or role exists, so the invite gives no access.
- Accepting (`POST /auth/staff-invite/accept`, public, per-IP throttled) needs the emailed token, which proves
  the person reads that inbox. If the browser is signed in as a **different** account, accepting is refused
  (`403 SIGNED_IN_AS_DIFFERENT_USER`); a stale session is refused too (`401 SESSION_INVALID`), never treated as
  signed out. An existing account is linked as it is: its password and profile are not changed. A new person, or
  an account that never set a password, chooses a password on the accept page; a new account is created from
  the typed name and phone.
- Accepting claims the invitation with a conditional update (open, unexpired, same token), so a link works once,
  even with two clicks at the same time. The `gym_staff` row and role are created in the same transaction.
- Declining is doing nothing: an ignored invitation leaves no record but the invitation itself, and it can't be
  accepted after it expires.
- The owner can **cancel** an open invitation (`DELETE /gyms/:gymId/staff/invitations/:invitationId`, the link
  stops working) or **resend** it (`POST …/invitations/:invitationId/resend`: a new link and a new 7 days, the
  old link stops working; also works for an expired one). Only an owner can cancel or resend an owner invite.
- One open invitation per gym and email (`409 STAFF_INVITE_PENDING`); inviting someone already on the team is
  `409 STAFF_ALREADY_EXISTS`.

Accepting is web only: the link opens the web app on any device, and the mobile app has no invitation screen.

Staff records created before migration 0075 keep working: a staff member who never set a password still shows
"Invite pending" and can be sent a fresh activation link (`POST /gyms/:gymId/staff/:staffId/resend-invite`).

Deleting a member account keeps the login only while the person still has an **active** staff record somewhere
(or another membership, or an organisation role). A deactivated staff record or a pending invitation doesn't.

---

## Roles

Three predefined system roles (`roles`, `is_system_role = true`), mirrored by `StaffRole`
(`apps/api/src/common/enums/staff-role.enum.ts`) and migration `0051_roles_owner_staff_trainer`:

| | Owner | Staff | Trainer (app only) |
|---|---|---|---|
| Members: name and status | ✓ | ✓ | ✓ |
| Members: contact details, plan, prices, renewals (`members.details`) | ✓ | ✓ | — |
| Register, edit, renew, suspend members | ✓ | ✓ | — |
| Delete members | ✓ | — | — |
| Check-ins | ✓ | ✓ | ✓ |
| Announcements: post | ✓ | ✓ | — (can read) |
| Community chat moderation, in every channel (`chat.manage`) | ✓ | ✓ | ✓ |
| Community channels: create, edit, archive, approve join requests (`chat.channels.manage`) | ✓ | ✓ | — |
| Leaderboard: submit and review PRs | ✓ | ✓ | ✓ |
| Leaderboard settings and lift ladders (`leaderboard.manage`) | ✓ | ✓ (owner can switch off) | — |
| Badges: award | ✓ | ✓ | ✓ |
| Badges: create custom badges (`badges.manage`) | ✓ | — | — |
| Plans (`plans.view`) | ✓ | ✓ | — |
| AI assistant (`insights.query`) | ✓ | ✓ (no revenue questions) | — |
| Reports and revenue, staff management, gym settings, billing | ✓ | — | — |

- **A member's own fitness data is theirs only.** No staff permission covers the member's fitness profile, weight logs,
  food logs, meal and workout plans, health-based fitness plan, AI coach, AI suggestions or AI usage: those routes use `MemberSelfGuard`, so
  staff and organisation tokens get `403`. `members.details` covers contact details, plan, prices and payments.
  The web member hub and the staff app show contact, plan, payments and check-ins, not fitness data.
- **Several people can be Owner.** That's the answer for a manager who needs everything.
- **Roles combine.** Permissions are the union of a person's roles, so a staff member who also coaches can hold
  Staff + Trainer (Staff already covers the trainer's permissions).
- **Trainers** see members' name and status only: list and detail responses are reduced by
  `visibleMember()` (`modules/members/domain/member-visibility.ts`) without `members.details`. They use the app:
  the web dashboard is for people with Owner or Staff (`usesWebDashboard()` in `apps/web/src/lib/roles.ts`), and
  everyone else is sent to `/[code]/not-staff?as=trainer` (or `as=member`), both at sign-in and from the dashboard
  layout. Sign-in keeps no web session for them (the refresh token is revoked and no cookies are set); a session
  that started before someone became trainer-only gets a Sign out button on that page.
- **Web pages** are guarded by the same permission as their menu item (e.g. Settings needs `gym.settings`, Staff
  needs `staff.manage`; member pages need `members.view`, adding a member needs `members.create`), so typing a URL
  leads back to the dashboard instead of an empty page.
- **Staff app screens** behind a More menu tool are guarded the same way (`withStaffPermission()` in
  `apps/mobile/src/components/StaffPermissionGate.tsx`): Plans needs `plans.view`, Renewals `members.details`, the
  AI assistant `insights.query`, Badges `badges.award` and Community chat `chat.manage`. Opened by a link without the
  permission, they say plainly that the role can't use them. A staff-only account (no membership at the gym) never
  sees the member app: `(member)/_layout.tsx` sends a link like `/chat` to the staff screen of the same name.
- The matrix lives in `db/seeds/003_role_permissions.sql` (fresh databases) and migrations 0051, 0053 and 0070
  (existing ones). Change them together.

---

## Owner switches (per gym)

Because gyms are set up differently, the owner can switch selected permissions on or off for Staff or Trainer in
their own gym. A role's permissions in `role_permissions` stay the default; a row in
`gym_role_permission_overrides` changes one permission for one role in one gym.

- **Adjustable pairs are listed in code:** `ROLE_SETTINGS` in `apps/api/src/common/auth/role-settings.ts`. To make
  another permission adjustable, add a setting there; nothing else changes. Overrides for anything not on the list
  are ignored, and the Owner role is never overridden.
- **Today's setting:** `STAFF_MANAGES_LEADERBOARD` (Staff · `leaderboard.manage`, on by default). It covers the
  leaderboard lifts and the lift ladders.
- **API (Owner only, `gym.settings`):** `GET /gyms/:gymId/role-settings` and
  `PUT /gyms/:gymId/role-settings/:key { "enabled": bool }`. Switching back to the default deletes the row.
  Changes are logged (`role setting changed gym=… setting=… enabled=… by=…`).
- **Tokens apply overrides per role before the union** (`gymClaims()`), so switching Staff's leaderboard off
  doesn't affect someone who is also an Owner. It takes effect at each person's next token refresh, within the
  access-token lifetime (`JWT_ACCESS_EXPIRES_IN`, 15 minutes by default).

## Staff who are also members

A trainer who trains at the same gym has both a `gym_staff` and a `gym_members` row. Their gym token then has
their staff roles **plus** `MEMBER`, and the member permissions (`checkins.self`, `announcements.view`,
`leaderboard.submit.self`), so the
app can offer a member view. One function builds the token's roles and permissions for login and refresh:
`gymClaims()` in `modules/identity/domain/gym-claims.ts`. Someone who is neither staff nor a member can't sign in.

---

## Member permissions

Every member's token carries the same three permissions. They aren't stored per gym or role: `MEMBER_PERMISSIONS`
in `modules/identity/domain/gym-claims.ts` adds them at login and refresh, so changing them needs no migration.

| Permission | Lets the member |
|---|---|
| `checkins.self` | Check in and out, and see their own check-ins |
| `announcements.view` | Read announcements |
| `leaderboard.submit.self` | Upload a PR proof photo and submit their own PR. The member comes from the token, the PR is always `PENDING` until staff with `leaderboard.review` approve it, and a `memberId` in the body (submitting for someone else, approved at once) still needs `leaderboard.review` |

## Permissions

Permission keys are listed in the `Permission` enum (`common/enums/permission.enum.ts`), matching the
`permissions` table. They are embedded in the JWT at login and refresh, so **role changes apply at the next
token refresh or sign-in**.

Use cases check them with the shared helpers in `common/auth/authorization.ts`:

```ts
assertGymAccess(caller, gymId);
assertPermission(caller, Permission.MEMBERS_CREATE);
```

Never check role names for access (`roles.includes('STAFF')`). The exceptions are the owner-protection rules in
`modules/staff/domain/staff-management.rules.ts`, which are about the Owner role itself.

---

## Invariants

- Roles are predefined; gyms don't create custom roles.
- A user must be active in `gym_staff` (or a member) to act in a gym; permissions apply only to that gym.
- `gymId` comes from the authenticated context, never the request body.
- Only an owner grants, removes or acts on the Owner role. Nobody changes their own roles or deactivates themself.
- Org tokens (the organization owner) pass permission checks for gyms they own; `GymAccessGuard` scopes them.
  Their org role must be one that manages gyms (all three org roles today); any other fails closed.

## Edge cases

- **Staff with no roles:** no permissions, so protected endpoints refuse them.
- **Staff removed from a gym:** their next refresh fails unless they are also a member, who then gets a member token.
- **Role changed:** takes effect at the next token refresh.
