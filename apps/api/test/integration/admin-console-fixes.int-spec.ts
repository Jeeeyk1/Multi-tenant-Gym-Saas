import { AccessTokenService } from '../../src/common/auth/access-token.service';
import { createTestApp, TestApp } from './support/test-app';
import { buildWorld, uniqueEmail, uniqueTag, World } from './support/world';
import { api } from './support/http';

/** Fixes from the first admin console QA round, API side (BUG-0156, BUG-0159, BUG-0160, BUG-0164, BUG-0167). */
describe('Admin console fixes', () => {
  let t: TestApp;
  let world: World;
  let adminId: string;
  let admin: string;
  let billingPlanId: string;

  beforeAll(async () => {
    t = await createTestApp();
    world = await buildWorld(t.prisma);
    // The admin sign-in (password + authenticator) is covered in auth.int-spec; here the token is signed directly.
    const email = uniqueEmail('admin');
    const row = await t.prisma.systemAdmin.create({ data: { email, passwordHash: 'not-used-here' } });
    adminId = row.id;
    admin = t.app.get(AccessTokenService).signAdmin({ sub: row.id, type: 'system_admin', email, sessionVersion: row.sessionVersion });
    billingPlanId = (await t.prisma.plan.findFirstOrThrow({ where: { isActive: true }, select: { id: true } })).id;
  });
  afterAll(() => t.close());

  const gymCode = () => `QA${uniqueTag().toUpperCase()}`;
  const invite = (override: object = {}) => ({
    gymName: 'QA Admin Gym',
    gymCode: gymCode(),
    ownerEmail: uniqueEmail('owner'),
    ownerFullName: 'Olga Owner',
    planId: billingPlanId,
    trialDays: 14,
    ...override,
  });

  describe('BUG-0156: blank names', () => {
    it.each([
      ['a gym name of only spaces', { gymName: '   ' }],
      ['an owner name of only spaces', { ownerFullName: '   ' }],
    ])('refuses %s and creates nothing', async (_label, override) => {
      const body = invite(override);
      const res = await api(t.app).post('/admin/gyms', body, admin);
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
      expect(await t.prisma.gym.findFirst({ where: { code: body.gymCode } })).toBeNull();
    });

    it('saves trimmed gym, organization and owner names', async () => {
      const body = invite({ gymName: '  QA Trim Gym  ', ownerFullName: ' Olga Owner ' });
      const res = await api(t.app).post('/admin/gyms', body, admin);
      expect(res.status).toBe(201);

      const gym = await t.prisma.gym.findUniqueOrThrow({
        where: { id: res.body.gymId },
        select: { name: true, organization: { select: { name: true, slug: true } } },
      });
      expect(gym).toMatchObject({ name: 'QA Trim Gym', organization: { name: 'QA Trim Gym' } });
      expect(gym.organization.slug).toMatch(/^qa-trim-gym(-\d+)?$/);
      const owner = await t.prisma.user.findUniqueOrThrow({ where: { email: body.ownerEmail } });
      expect(owner.fullName).toBe('Olga Owner');
    });
  });

  describe('BUG-0159: unknown and malformed ids', () => {
    const NIL = '00000000-0000-0000-0000-000000000000';
    const routes: [string, string, (id: string) => string, object | undefined, string][] = [
      ['gym status', 'PATCH', (id) => `/admin/gyms/${id}/status`, { status: 'SUSPENDED' }, 'GYM_NOT_FOUND'],
      ['gym detail', 'GET', (id) => `/admin/gyms/${id}`, undefined, 'GYM_NOT_FOUND'],
      ['resend invite', 'POST', (id) => `/admin/gyms/${id}/resend-invite`, undefined, 'GYM_NOT_FOUND'],
      ['extend trial', 'POST', (id) => `/admin/gyms/${id}/extend-trial`, { days: 7 }, 'SUBSCRIPTION_NOT_FOUND'],
      ['invoice verify', 'POST', (id) => `/admin/invoices/${id}/verify`, undefined, 'INVOICE_NOT_FOUND'],
      ['invoice reject', 'POST', (id) => `/admin/invoices/${id}/reject`, { reason: 'Wrong reference' }, 'INVOICE_NOT_FOUND'],
      ['plan edit', 'PATCH', (id) => `/admin/plans/${id}`, { name: 'Renamed' }, 'PLAN_NOT_FOUND'],
      ['plan delete', 'DELETE', (id) => `/admin/plans/${id}`, undefined, 'PLAN_NOT_FOUND'],
      ['billing plan AI caps', 'PATCH', (id) => `/admin/billing-plans/${id}`, { assistantAiCapUsd: 1, memberAiCapUsd: 1 }, 'PLAN_NOT_FOUND'],
      ['signup request', 'GET', (id) => `/admin/signup-requests/${id}`, undefined, 'SIGNUP_REQUEST_NOT_FOUND'],
      ['signup request status', 'PATCH', (id) => `/admin/signup-requests/${id}/status`, { status: 'CONTACTED' }, 'SIGNUP_REQUEST_NOT_FOUND'],
      ['signup request convert', 'POST', (id) => `/admin/signup-requests/${id}/convert`, { gymId: NIL }, 'SIGNUP_REQUEST_NOT_FOUND'],
    ];
    const send = (method: string, path: string, body?: object) => api(t.app).call(method, `/api/v1${path}`, admin, body);

    it.each(routes)('%s: a malformed id answers 400 INVALID_ID', async (_label, method, path, body) => {
      const res = await send(method, path('abc'), body);
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('INVALID_ID');
    });

    it.each(routes)('%s: an unknown id answers 404 with a code', async (_label, method, path, body, code) => {
      const res = await send(method, path(NIL), body);
      expect(res.status).toBe(404);
      expect(res.body.code).toBe(code);
    });

    it('deleting a plan twice answers 204, then 404 PLAN_NOT_FOUND', async () => {
      const created = await api(t.app).post('/admin/plans', { name: 'QA Delete Twice', priceMonthly: 10, features: [], isActive: false }, admin);
      expect(created.status).toBe(201);

      expect((await api(t.app).delete(`/admin/plans/${created.body.id}`, admin)).status).toBe(204);
      const again = await api(t.app).delete(`/admin/plans/${created.body.id}`, admin);
      expect(again.status).toBe(404);
      expect(again.body.code).toBe('PLAN_NOT_FOUND');
    });

    it('converting a lead to a gym that does not exist answers 404 GYM_NOT_FOUND and leaves the lead open', async () => {
      const lead = await t.prisma.signupRequest.create({
        data: { gymName: 'QA Lead Gym', ownerName: 'Lee Lead', email: uniqueEmail('lead'), phone: '+639171234567' },
      });
      const res = await api(t.app).post(`/admin/signup-requests/${lead.id}/convert`, { gymId: NIL }, admin);
      expect(res.status).toBe(404);
      expect(res.body.code).toBe('GYM_NOT_FOUND');
      expect((await t.prisma.signupRequest.findUniqueOrThrow({ where: { id: lead.id } })).convertedGymId).toBeNull();
    });
  });

  describe('BUG-0160: subscription plan limits', () => {
    const plan = { name: 'QA Limits Plan', priceMonthly: 100, features: ['Member app'], isActive: false };

    it.each([
      ['an empty name', { name: '' }],
      ['a 5000-character name', { name: 'n'.repeat(5000) }],
      ['a price the column cannot hold', { priceMonthly: 1_000_000_000 }],
      ['a huge sort order', { sortOrder: 1e12 }],
      ['a huge member limit', { memberLimit: 1e12 }],
    ])('refuses %s with 400 VALIDATION_FAILED on create and edit', async (_label, override) => {
      const created = await api(t.app).post('/admin/plans', { ...plan, ...override }, admin);
      expect(created.status).toBe(400);
      expect(created.body.code).toBe('VALIDATION_FAILED');

      const existing = await t.prisma.saasPlan.create({ data: { ...plan, name: `QA Edit ${uniqueTag()}` } });
      const edited = await api(t.app).patch(`/admin/plans/${existing.id}`, override, admin);
      expect(edited.status).toBe(400);
      expect(edited.body.code).toBe('VALIDATION_FAILED');
      await t.prisma.saasPlan.delete({ where: { id: existing.id } });
    });

    it('saves a plan at the limits', async () => {
      const res = await api(t.app).post(
        '/admin/plans',
        { ...plan, name: 'n'.repeat(100), priceMonthly: 10_000_000, priceYearly: 10_000_000, memberLimit: 1_000_000, sortOrder: 1000 },
        admin,
      );
      expect(res.status).toBe(201);
      await t.prisma.saasPlan.delete({ where: { id: res.body.id } });
    });
  });

  describe('BUG-0164: verifying a payment records the admin', () => {
    it('sets verified_by from the signed-in admin and ignores one in the body', async () => {
      const invoiceId = world.b.invoiceId;
      await t.prisma.invoice.update({
        where: { id: invoiceId },
        data: { status: 'AWAITING_VERIFICATION', paymentReference: 'QA-REF-1', paymentSubmittedAt: new Date() },
      });

      const res = await api(t.app).post(`/admin/invoices/${invoiceId}/verify`, { verifiedBy: world.a.owner.userId }, admin);
      expect(res.status).toBe(200);

      const invoice = await t.prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
      expect(invoice).toMatchObject({ status: 'PAID', verifiedBy: adminId });
      expect(invoice.paidAt).not.toBeNull();
    });
  });

  describe('BUG-0167: Overview total users', () => {
    it('leaves out deleted accounts, matching the Users page', async () => {
      await t.prisma.user.create({ data: { email: uniqueEmail('deleted'), fullName: 'Deleted member', deletedAt: new Date() } });

      const stats = await api(t.app).get('/admin/stats', admin);
      const users = await api(t.app).get('/admin/users?limit=1', admin);
      expect(stats.status).toBe(200);
      expect(users.status).toBe(200);
      expect(stats.body.totalUsers).toBe(await t.prisma.user.count({ where: { deletedAt: null } }));
      expect(stats.body.totalUsers).toBe(users.body.total);
    });
  });
});
