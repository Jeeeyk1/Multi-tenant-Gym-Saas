# Web portal and admin console — test catalogue

Smoke checks for the web staff portal (`apps/web`) and the admin console (`apps/admin`), one pass through each
main flow. How each check is tested: **pw** means a Playwright spec in `e2e/tests/` (runs in CI, job
"E2E smoke (web + admin)"). How to run them: [`docs/03-engineering/e2e-testing.md`](../03-engineering/e2e-testing.md).

Latest results are from `test/web-admin-e2e` (from `develop@4710331`), Run 1 in `runs/2026-12-10-web-admin.md`.

## Web portal

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| WA-W01 | Owner signs in with gym code, email and password; lands on the dashboard with Billing in the menu | pw `web/auth.setup.ts` | pass |
| WA-W02 | Owner registers a member with a plan; the member page opens and the member is in the list | pw `web/members.spec.ts` | pass (with a plan created by the suite; the seeded plan fails, E2E-2) |
| WA-W03 | Owner checks the new member in from the top bar; they show under In the gym now | pw `web/members.spec.ts` | pass (E2E-1 fixed) |
| WA-W04 | Owner renews the membership; renewal history and the Renewals page show it | pw `web/members.spec.ts` | pass |
| WA-W05 | Owner invites a staff member; the row shows Invite pending | pw `web/staff.spec.ts` | pass |
| WA-W06 | Owner dismisses a reported chat message (it leaves the queue) | pw `web/chat-moderation.spec.ts` | pass |
| WA-W07 | Owner removes a reported chat message after confirming (it leaves the queue) | pw `web/chat-moderation.spec.ts` | pass |
| WA-W08 | Billing page loads with the plan and the open invoice | pw `web/billing.spec.ts` | pass |
| WA-W09 | Staff sign in; Billing, Staff and Settings are not in the menu and their URLs redirect to the dashboard | pw `web/staff-access.spec.ts` | pass |
| WA-W10 | Owner cancels a pending invite after confirming; the row leaves the list | pw `web/staff.spec.ts` | pass (2026-12-11) |
| WA-W11 | A staff invitation link with an unknown token says the link isn't valid | pw `web/staff.spec.ts` | pass (2026-12-11) |
| WA-W12 | A new person opens their invitation, sets a password, joins, and lands on the gym sign-in with "You've joined the team"; the same link then says Already accepted | manual (Playwright script) | pass (2026-12-11) |
| WA-W13 | Opening an invitation while signed in as another account is refused; Sign out returns to the invitation, which the invited existing account accepts without a password | manual (Playwright script) | pass (2026-12-11) |
| WA-W14 | An expired invitation link says so; the staff list shows the typed name with Invite expired, and Resend invite turns it back to Invite pending | manual (Playwright script) | pass (2026-12-11) |

Staff invitation API rules (no existence leak, typed data only, single use, other gyms) are covered by
`apps/api/test/integration/staff-invitations.int-spec.ts`. Run record: `runs/2026-12-11-staff-invitations.md`.

## Admin console

| Id | Check | How | Last result |
|----|-------|-----|-------------|
| WA-A01 | A new admin's first sign-in sets up the authenticator (key, code, backup codes) and opens the console | pw `admin/admin.spec.ts` | pass |
| WA-A02 | Admin signs in with password and an authenticator code; the gym list shows Dev Gym | pw `admin/admin.spec.ts` | pass |
| WA-A03 | Admin verifies a submitted payment; it leaves Payments and the invoice shows Paid | pw `admin/admin.spec.ts` | pass |
