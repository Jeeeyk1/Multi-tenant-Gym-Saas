import * as bcrypt from 'bcrypt';
import { Secret, TOTP } from 'otpauth';
import { hashToken } from '../../src/common/auth/token-hash';
import { MemberStatus, StaffRole } from '../../src/common/enums';
import { createTestApp, TestApp } from './support/test-app';
import { buildWorld, PASSWORD, uniqueEmail, World } from './support/world';
import { api, gymLogin } from './support/http';

/** Same settings as the API's TotpAdapter: SHA1, 6 digits, 30 seconds. */
function totpCode(secret: string, at = Date.now()): string {
  return new TOTP({ secret: Secret.fromBase32(secret), algorithm: 'SHA1', digits: 6, period: 30 }).generate({
    timestamp: at,
  });
}

describe('Auth', () => {
  let t: TestApp;
  let world: World;

  beforeAll(async () => {
    t = await createTestApp();
    world = await buildWorld(t.prisma);
  });
  afterAll(() => t.close());

  describe('gym sign-in, refresh and sign-out', () => {
    it('signs in, rotates the refresh token, and signs out', async () => {
      const http = api(t.app);
      const session = await gymLogin(t.app, world.a.gymCode, world.a.staff.email);

      const refreshed = await http.post('/auth/refresh', { refreshToken: session.refreshToken });
      expect(refreshed.status).toBe(200);
      expect(refreshed.body.refreshToken).not.toBe(session.refreshToken);
      const me = await http.get(`/gyms/${world.a.gymId}/members`, refreshed.body.accessToken);
      expect(me.status).toBe(200);

      expect((await http.post('/auth/logout', { refreshToken: refreshed.body.refreshToken })).status).toBe(204);
      expect((await http.post('/auth/refresh', { refreshToken: refreshed.body.refreshToken })).status).toBe(401);
    });

    it('refuses a rotated token inside the grace window without ending the newer session', async () => {
      const http = api(t.app);
      const first = await gymLogin(t.app, world.a.gymCode, world.a.trainer.email);
      const second = await http.post('/auth/refresh', { refreshToken: first.refreshToken });
      expect(second.status).toBe(200);

      expect((await http.post('/auth/refresh', { refreshToken: first.refreshToken })).status).toBe(401);
      expect((await http.post('/auth/refresh', { refreshToken: second.body.refreshToken })).status).toBe(200);
    });

    it('ends every session of the user when a rotated token comes back after the grace window', async () => {
      const http = api(t.app);
      const first = await gymLogin(t.app, world.a.gymCode, world.a.member2.email);
      const second = await http.post('/auth/refresh', { refreshToken: first.refreshToken });
      expect(second.status).toBe(200);
      // Rotated a minute ago, i.e. well past the 30-second grace.
      await t.prisma.refreshToken.update({
        where: { tokenHash: hashToken(first.refreshToken) },
        data: { replacedAt: new Date(Date.now() - 60_000) },
      });

      expect((await http.post('/auth/refresh', { refreshToken: first.refreshToken })).status).toBe(401);
      expect((await http.post('/auth/refresh', { refreshToken: second.body.refreshToken })).status).toBe(401);
      const live = await t.prisma.refreshToken.count({ where: { userId: world.a.member2.userId, isRevoked: false } });
      expect(live).toBe(0);
    });

    it('refuses a wrong password with 401', async () => {
      const res = await api(t.app).post('/auth/gym/login', {
        gymCode: world.a.gymCode,
        email: world.a.staff.email,
        password: 'not-the-password',
      });
      expect(res.status).toBe(401);
    });

    it('answers 403 MEMBERSHIP_SUSPENDED to a suspended member', async () => {
      await t.prisma.gymMember.update({ where: { id: world.b.member2.memberId }, data: { status: MemberStatus.SUSPENDED } });
      const res = await api(t.app).post('/auth/gym/login', {
        gymCode: world.b.gymCode,
        email: world.b.member2.email,
        password: PASSWORD,
      });
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('MEMBERSHIP_SUSPENDED');
    });

    it("refuses a gym's people at another gym's sign-in", async () => {
      const res = await api(t.app).post('/auth/gym/login', {
        gymCode: world.b.gymCode,
        email: world.a.member1.email,
        password: PASSWORD,
      });
      expect([401, 403]).toContain(res.status);
    });
  });

  describe('invitations', () => {
    it('invites a member, who activates the account and signs in', async () => {
      const http = api(t.app);
      const owner = await gymLogin(t.app, world.a.gymCode, world.a.owner.email);
      const email = uniqueEmail('invited-member');
      const created = await http.post(
        `/gyms/${world.a.gymId}/members`,
        { email, fullName: 'Invited Member', planId: world.a.planId },
        owner.accessToken,
      );
      expect(created.status).toBe(201);

      const token = t.email.lastToken('sendMemberInvite', email);
      expect(await t.prisma.userToken.count({ where: { tokenHash: token } })).toBe(0); // stored hashed only
      expect((await http.post('/auth/activate', { token, password: 'Member-Pass-123' })).status).toBe(200);
      expect((await http.post('/auth/activate', { token, password: 'Member-Pass-123' })).status).toBeGreaterThanOrEqual(400);

      const session = await gymLogin(t.app, world.a.gymCode, email, 'Member-Pass-123');
      const me = await http.get(`/gyms/${world.a.gymId}/members/me`, session.accessToken);
      expect(me.status).toBe(200);
    });

    it('stores an invited email lower-cased, and signs in whatever its case', async () => {
      const http = api(t.app);
      const owner = await gymLogin(t.app, world.a.gymCode, world.a.owner.email);
      const email = uniqueEmail('mixed-case');
      const typed = `  ${email.toUpperCase()} `;
      const created = await http.post(
        `/gyms/${world.a.gymId}/members`,
        { email: typed, fullName: 'Mixed Case', planId: world.a.planId },
        owner.accessToken,
      );
      expect(created.status).toBe(201);
      expect(await t.prisma.user.count({ where: { email } })).toBe(1);

      // The same person typed with other capitals is the same account, not a second one.
      const again = await http.post(
        `/gyms/${world.a.gymId}/members`,
        { email: email.replace(/^./, (c) => c.toUpperCase()), fullName: 'Mixed Case', planId: world.a.planId },
        owner.accessToken,
      );
      expect(again.status).toBeGreaterThanOrEqual(400);
      expect(await t.prisma.user.count({ where: { email: { equals: email, mode: 'insensitive' } } })).toBe(1);

      const token = t.email.lastToken('sendMemberInvite', email);
      expect((await http.post('/auth/activate', { token, password: 'Member-Pass-123' })).status).toBe(200);
      await gymLogin(t.app, world.a.gymCode, email.toUpperCase(), 'Member-Pass-123');
    });

    it('enforces one account per email whatever its case in the database too', async () => {
      const email = uniqueEmail('db-case');
      await t.prisma.user.create({ data: { email, fullName: 'One' } });
      await expect(t.prisma.user.create({ data: { email: email.toUpperCase(), fullName: 'Two' } })).rejects.toThrow();
    });

    it('invites a new staff member, who accepts with a password and signs in', async () => {
      const http = api(t.app);
      const owner = await gymLogin(t.app, world.a.gymCode, world.a.owner.email);
      const email = uniqueEmail('invited-staff');
      const invited = await http.post(
        `/gyms/${world.a.gymId}/staff`,
        { email, fullName: 'Invited Staff', role: StaffRole.STAFF },
        owner.accessToken,
      );
      expect(invited.status).toBe(201);

      const token = t.email.lastToken('sendStaffInvitation', email);
      expect((await http.post('/auth/staff-invite/accept', { token, password: 'Staff-Pass-1234' })).status).toBe(200);
      const session = await gymLogin(t.app, world.a.gymCode, email, 'Staff-Pass-1234');
      expect((await http.get(`/gyms/${world.a.gymId}/members`, session.accessToken)).status).toBe(200);
    });
  });

  describe('password reset', () => {
    it('resets the password with the emailed link and ends existing sessions', async () => {
      const http = api(t.app);
      const before = await gymLogin(t.app, world.b.gymCode, world.b.staff.email);

      expect((await http.post('/auth/forgot-password', { email: world.b.staff.email })).status).toBe(204);
      const token = await t.email.waitForToken('sendPasswordReset', world.b.staff.email);
      expect((await http.post('/auth/reset-password', { token, password: 'Brand-New-Pass-1' })).status).toBe(204);

      expect((await http.post('/auth/refresh', { refreshToken: before.refreshToken })).status).toBe(401);
      const old = await http.post('/auth/gym/login', { gymCode: world.b.gymCode, email: world.b.staff.email, password: PASSWORD });
      expect(old.status).toBe(401);
      await gymLogin(t.app, world.b.gymCode, world.b.staff.email, 'Brand-New-Pass-1');
      expect((await http.post('/auth/reset-password', { token, password: 'Another-Pass-12' })).status).toBeGreaterThanOrEqual(400);
    });

    it('refuses a new password longer than 72 characters (bcrypt would cut it)', async () => {
      const http = api(t.app);
      await http.post('/auth/forgot-password', { email: world.b.trainer.email });
      const token = await t.email.waitForToken('sendPasswordReset', world.b.trainer.email);
      expect((await http.post('/auth/reset-password', { token, password: 'a'.repeat(73) })).status).toBe(400);
      expect((await http.post('/auth/activate', { token, password: 'a'.repeat(73) })).status).toBe(400);
      expect((await http.post('/auth/reset-password', { token, password: 'a'.repeat(72) })).status).toBe(204);
    });

    it('answers 204 for an unknown email and sends nothing', async () => {
      const email = uniqueEmail('nobody');
      expect((await api(t.app).post('/auth/forgot-password', { email })).status).toBe(204);
      await new Promise((resolve) => setTimeout(resolve, 200)); // the lookup runs after the response
      expect(t.email.sent.some((e) => e.to === email)).toBe(false);
    });

    it('lets only one of two simultaneous requests use a reset link', async () => {
      const http = api(t.app);
      await http.post('/auth/forgot-password', { email: world.b.member1.email });
      const token = await t.email.waitForToken('sendPasswordReset', world.b.member1.email);

      const results = await Promise.all([
        http.post('/auth/reset-password', { token, password: 'Parallel-Pass-01' }),
        http.post('/auth/reset-password', { token, password: 'Parallel-Pass-02' }),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([204, 401]);
    });

    it('refuses a common password', async () => {
      const http = api(t.app);
      await http.post('/auth/forgot-password', { email: world.b.member2.email });
      const token = await t.email.waitForToken('sendPasswordReset', world.b.member2.email);
      const res = await http.post('/auth/reset-password', { token, password: 'Password1' });
      expect(res.status).toBe(400);
    });
  });

  describe('system admin', () => {
    const adminEmail = uniqueEmail('admin');
    const adminPassword = 'Admin-Pass-12345';

    beforeAll(async () => {
      await t.prisma.systemAdmin.create({
        data: { email: adminEmail, passwordHash: await bcrypt.hash(adminPassword, 10) },
      });
    });

    it('needs an authenticator code: set up on the first sign-in, a fresh code afterwards', async () => {
      const http = api(t.app);
      const step = await http.post('/auth/admin/login', { email: adminEmail, password: adminPassword });
      expect(step.status).toBe(200);
      expect(step.body).toMatchObject({ mfaSetupRequired: true });
      expect(step.body.accessToken).toBeUndefined();
      // The step token is not an admin token.
      expect((await http.get('/admin/stats', step.body.mfaToken)).status).toBe(401);

      const setup = await http.post('/auth/admin/mfa/setup', { mfaToken: step.body.mfaToken });
      expect(setup.status).toBe(200);
      const secret: string = setup.body.secret;

      expect((await http.post('/auth/admin/mfa/enable', { mfaToken: step.body.mfaToken, code: '000000' })).status).toBe(401);
      const enabledAt = Date.now();
      const firstCode = totpCode(secret, enabledAt);
      const enabled = await http.post('/auth/admin/mfa/enable', { mfaToken: step.body.mfaToken, code: firstCode });
      expect(enabled.status).toBe(200);
      expect(enabled.body.backupCodes).toHaveLength(10);
      expect((await http.get('/admin/stats', enabled.body.accessToken)).status).toBe(200);

      const again = await http.post('/auth/admin/login', { email: adminEmail, password: adminPassword });
      expect(again.body).toMatchObject({ mfaRequired: true });
      // The code accepted at enable can't be used again; the next 30-second code can.
      const reused = await http.post('/auth/admin/mfa/verify', { mfaToken: again.body.mfaToken, code: firstCode });
      expect(reused.status).toBe(401);
      const verified = await http.post('/auth/admin/mfa/verify', {
        mfaToken: again.body.mfaToken,
        code: totpCode(secret, enabledAt + 30_000),
      });
      expect(verified.status).toBe(200);
      const adminToken: string = verified.body.accessToken;

      // Admin and app tokens each work only on their own routes.
      expect((await http.get('/admin/stats', adminToken)).status).toBe(200);
      expect((await http.get(`/gyms/${world.a.gymId}/members`, adminToken)).status).toBe(401);
      const owner = await gymLogin(t.app, world.a.gymCode, world.a.owner.email);
      expect((await http.get('/admin/stats', owner.accessToken)).status).toBe(401);
    });
  });
});
