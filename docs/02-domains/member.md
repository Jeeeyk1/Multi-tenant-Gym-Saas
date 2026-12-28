# Members Domain

## Purpose

The Members domain manages:

- gym membership enrollment
- membership lifecycle (active, expired, suspended)
- membership plans and pricing
- renewals
- member identity within a gym

This domain directly affects:
- access control
- check-ins
- revenue tracking

---

## Core entities

### GymMember

Represents a user's membership in a specific gym.

Key fields:

- id
- gym_id
- user_id
- membership_plan_id
- membership_number (globally unique)
- qr_code_token (globally unique)
- status
- expiry_date
- joined_at

---

### MembershipPlan

Defines pricing and duration.

Key fields:

- id
- gym_id
- name
- price
- duration_days
- is_active

Note:
- plan selection includes staff-applied pricing (promo, student, etc.)
- promo system is handled operationally (not via plan_promos table in MVP)

---

### MembershipRenewal

Audit record of renewals.

Key fields:

- id
- member_id
- previous_expiry
- new_expiry
- amount_paid
- renewed_by
- renewed_at

---

## Relationships

- one user → many gym memberships (across different gyms)
- one gym → many members
- one membership → one plan
- one membership → many renewals

Constraint:

```text
UNIQUE(gym_id, user_id)
```

---

## Membership status rules

| Status | Can login | Can check in | Can use features | Notes |
|---|---|---|---|---|
| ACTIVE | ✅ | ✅ | ✅ | Full access |
| EXPIRED | ✅ | ❌ | ❌ | Login only, no gym features |
| SUSPENDED | ✅ | ❌ | ❌ | Gym-scoped block, login unaffected |
| DELETED | — | ❌ | ❌ | The member deleted their account. The row now belongs to a "Deleted member" placeholder, kept for the gym's records. Staff can read its history but not change it (`MEMBER_DELETED`) |

**Membership dates are the gym's calendar days.**
`expiry_date` is a date, and "today" is always the gym's local date (`gyms.timezone`), never the server's or the
database's: production runs in UTC, and 00:00 to 08:00 in Manila is still the previous day there. A membership is
valid through its expiry date and lapses at the gym's next midnight. From then on it counts as `EXPIRED` everywhere,
even before the expiry job writes the status: check-in, chat, member AI and PR submissions refuse it, and
`GET /members/me` and `GET /members/:memberId` report `EXPIRED`, so Home, Membership and Check in agree. A new plan
(registering with a plan, or renewing a lapsed membership) starts from the gym's today. The rules live in
`modules/members/domain/membership-expiry.ts` (`hasMembershipExpired`, `effectiveMemberStatus`).

**Suspension is gym-scoped.**
A member suspended at one gym can still log in and access other gyms they belong to.
Suspension only blocks access within the gym where it was applied.

**Reactivating doesn't extend a membership.**
Staff can reactivate a SUSPENDED or EXPIRED member only while the expiry date hasn't passed (valid through the
expiry date, the same rule as check-in). Once it has, reactivate returns `409 MEMBERSHIP_EXPIRED` and the member
comes back through a renewal, which sets the new expiry and `ACTIVE` together. Otherwise staff would see an active
member who is still refused at check-in.

**A new member's expiry can't be in the past.**
Registering without a plan takes an expiry date of today or later; an earlier one answers
`422 INVALID_EXPIRY_DATE`. A new member starts `ACTIVE`, and with the date passed they would be refused at check-in.

`users.is_active = false` is the only platform-level login block. It is set by SUPER_ADMIN, or when a person deletes
their account (below), never by gym staff.

## Renewals due

Staff follow up on memberships that are about to end or have just ended (web Renewals → Due,
`GET /gyms/:gymId/members/renewals-due`). In the gym's own calendar, a membership is **due** when it is:
- `ACTIVE` and ends in the next 14 days, today included; or
- `ACTIVE` or `EXPIRED` and ended 1 to 30 days ago. An `ACTIVE` one there is waiting for the nightly expiry job.

Older expiries are lapsed members rather than renewals, and suspended members are left to staff. The list is sorted
by expiry date, oldest first. "Next 7 days" is the same window as the dashboard's "Expiring in 7 days" count.
The rule lives in `modules/members/domain/renewals-due.ts`.

## Deleting an account (member-initiated)
Required by the App Store and Play. `POST /gyms/:gymId/members/me/delete-account` with the member's password.
The account is anonymised rather than removed, so the gym's records still add up:
- **Deleted:** profile and health data, weight and food logs, fitness, workout and meal plans, workout sessions, PR
  submissions, badges, bulk-invite rows with their email, and their photos in storage (best effort after the delete;
  only files in their own upload folders, and PR photos no other submission uses).
- **Kept without a name:** renewals and check-ins. The membership row is moved to a placeholder "Deleted member" user,
  gets status `DELETED`, a new QR token, and drops out of the member list and the assistant's `find_member`.
- **Chat in this gym:** their message text is cleared and their chat memberships, reactions and reads here are removed,
  and their open chat sockets for this gym are closed. Not if they are staff at this gym: they chat under the same
  login as staff, so that stays.
- **The login:** if the person has no other role (staff, owner or member at another gym), the login is anonymised too:
  no email, name, phone or password, and sessions, devices and all chat go. Otherwise only the member side goes; a
  staff login stays until the owner removes it.
- An access token issued before the deletion is refused straight away on gym routes (`401 SESSION_ENDED`) when the
  person is only a member here. A token with a staff role keeps its staff access; its next refresh drops the member
  role.
- Two deletions at once: the second gets `404` (the row is claimed first, inside the transaction).
- Wrong password: `403 INVALID_PASSWORD` (not 401, so the apps don't treat it as an expired session). 5 attempts per
  15 minutes. Each deletion is logged with the gym, member and whether the login was deleted.

## Removing a member (staff)
`DELETE /gyms/:gymId/members/:memberId` (`members.delete`) does the same as a member deleting their account, above:
the same data is deleted or kept without a name, the login is anonymised when the person has no other role, and photos
are removed after the response. Their sessions at this gym always end, also when they are staff here (staff sign in
again and keep their staff access). A member already deleted or removed answers `409 MEMBER_DELETED`.

Deleting an account or removing a member also clears the person's own notes on chat reports here (all of them when
the login goes), their blocks in both directions (when the login goes) and their deload weeks.

Suspend and reactivate change the status only while it is still one they apply to, in the same statement as the
update, so a request racing an account deletion or another status change answers `409 MEMBER_STATUS_CHANGED`.

---

## Automated status transitions

### ACTIVE → EXPIRED
Triggered by: `MembershipExpiryJob` cron (runs hourly at :05)

Condition: `status = 'ACTIVE'` AND `expiry_date < today`, today being the gym's local date (`gyms.timezone`)

### EXPIRED → SUSPENDED
Triggered by: `AutoSuspendJob` cron (runs daily at 02:00 UTC)

Condition: `status = 'EXPIRED'` AND `expiry_date < now() - gym.auto_suspend_months`

Config: `gyms.auto_suspend_months` (default: `3`). Stored per gym so each gym can configure their own inactivity window.

Rationale: Members who have been expired for an extended period with no renewal activity are suspended to reflect their inactive relationship with the gym. This is not punitive — it is an operational status that prevents stale EXPIRED records from accumulating indefinitely.

See [cron-jobs.md](../03-engineering/cron-jobs.md) for cron job architecture and implementation rules.
