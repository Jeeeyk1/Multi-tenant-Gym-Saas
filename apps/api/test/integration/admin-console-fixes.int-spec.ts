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
    admin = t.app.get(AccessTokenService).signAdmin({ sub: row.id, type: 'system_admin', email });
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
});
