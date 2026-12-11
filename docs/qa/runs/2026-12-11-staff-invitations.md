# Staff invitations test run — 2026-12-11

## Run 1: staff invites for existing accounts need acceptance

- **Build:** `feat/staff-invite-acceptance` (from `develop@75977ae`), production builds (`next build` / `nest build`)
- **Environment:** local, Chromium (Playwright 1.65), throwaway database `gym_saas_features_inv_e2e` freshly
  migrated and seeded with the dev fixtures, Redis db 14; API on 9031, web on 9032, admin on 9033. Emails are not
  sent in this environment (no provider key), so the manual checks inserted invitations with a known token
  directly in the throwaway database.
- **Who:** features stream

| Check | How | Result |
|-------|-----|--------|
| WA-W05 Invite staff, row shows Invite pending | pw `web/staff.spec.ts` | pass |
| WA-W10 Cancel a pending invite | pw `web/staff.spec.ts` | pass |
| WA-W11 Unknown invitation link | pw `web/staff.spec.ts` | pass |
| WA-W12 New person accepts with a password, then the link says Already accepted | manual (Playwright script) | pass |
| WA-W13 Signed in as another account: refused, Sign out, accept as the existing account (no password asked) | manual (Playwright script) | pass |
| WA-W14 Expired link; Invite expired in the list; Resend turns it back to Invite pending | manual (Playwright script) | pass |
| Rest of the web and admin smoke suite (WA-W01–W09, WA-A01–A03) | pw | pass (13/13 tests) |

Also checked on the way: a password and its confirmation that differ show "Passwords do not match"; a password
shorter than 8 characters is stopped by the browser's own field check before submitting.

API integration (`staff-invitations.int-spec.ts`, 11 tests, all pass; full `test:int` 73/73):

- gym B inviting an email that has an account at gym A and inviting a brand-new email give the same status and
  body keys;
- before acceptance gym B has no `gym_staff` row for that person, cannot see their stored name, phone or user id
  in `GET /gyms/:gymId/staff`, and the person can't sign in to gym B;
- only the token's hash is stored;
- a session for a different account is refused on preview and accept (403), an invalid `Authorization` header
  gets 401, and nothing changes;
- the invited person accepts with the token: staff at gym B with the invited role, the password unchanged, a
  second accept answers `STAFF_INVITE_USED`;
- a new person needs a password (`422 PASSWORD_REQUIRED`), then gets an account with the typed name;
- one open invite per email; cancel makes the link `STAFF_INVITE_INVALID`; resend replaces the link and works for
  an expired invite;
- gym A cannot cancel or resend gym B's invitation (404 through its own URL, 403 through gym B's), and staff
  without `staff.manage` are refused.

## Bugs found

None in the new flow.

Noted, not a bug in this change: the row actions menu closes when the page scrolls (by design, it is fixed in
place), so an automated click on a menu item of a row near the bottom of a long list can miss it. The manual
script used a taller window.
