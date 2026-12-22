import request from 'supertest';
import { AccessTokenService } from '../../src/common/auth/access-token.service';
import type { OrgAuthUser } from '../../src/common/types/auth.types';
import { createTestApp, TestApp } from './support/test-app';
import { buildWorld, World } from './support/world';
import { api, orgLogin, PREFIX, uniqueIp } from './support/http';

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4c30000000049454e44ae426082', 'hex');

/** Gym settings routes with an org token: the org role must be one that manages gyms, and the gym must be the org's. */
describe('Gym settings with org tokens', () => {
  let t: TestApp;
  let world: World;

  beforeAll(async () => {
    t = await createTestApp();
    world = await buildWorld(t.prisma);
  });
  afterAll(() => t.close());

  const week = [{ dayOfWeek: 1, openTime: '06:00', closeTime: '22:00', isClosed: false }];
  const settingsCalls = (gymId: string, token: string) => ({
    profile: () => api(t.app).patch(`/gyms/${gymId}/profile`, { description: 'Org edit' }, token),
    schedules: () => api(t.app).patch(`/gyms/${gymId}/schedules`, { schedules: week }, token),
    roleSettings: () => api(t.app).get(`/gyms/${gymId}/role-settings`, token),
    logo: () =>
      request(t.app.getHttpServer())
        .post(`${PREFIX}/gyms/${gymId}/profile/logo`)
        .set('Authorization', `Bearer ${token}`)
        .set('X-Forwarded-For', uniqueIp())
        .attach('file', PNG, { filename: 'logo.png', contentType: 'image/png' }),
  });

  it('lets an ORG_ADMIN change their own gym (the docs give org admins gym management)', async () => {
    await t.prisma.organizationMember.updateMany({
      where: { organizationId: world.a.orgId, userId: world.a.owner.userId },
      data: { role: 'ORG_ADMIN' },
    });
    try {
      const { accessToken } = await orgLogin(t.app, world.a.orgSlug, world.a.owner.email);
      const calls = settingsCalls(world.a.gymId, accessToken);
      expect((await calls.profile()).status).toBe(200);
      expect((await calls.schedules()).status).toBe(200);
      expect((await calls.roleSettings()).status).toBe(200);
      expect((await calls.logo()).status).toBe(200);
    } finally {
      await t.prisma.organizationMember.updateMany({
        where: { organizationId: world.a.orgId, userId: world.a.owner.userId },
        data: { role: 'OWNER' },
      });
    }
  });

  it('refuses an org token whose role does not manage gyms, and changes nothing', async () => {
    const token = t.app.get(AccessTokenService).signUser({
      sub: world.a.owner.userId,
      type: 'org',
      organizationId: world.a.orgId,
      orgRole: 'VIEWER',
    } as unknown as OrgAuthUser);
    const before = await t.prisma.gymProfile.findUnique({ where: { gymId: world.a.gymId } });
    const uploads = t.storage.uploads.length;

    for (const [name, call] of Object.entries(settingsCalls(world.a.gymId, token))) {
      const res = await call();
      expect([name, res.status, res.body.code]).toEqual([name, 403, 'PERMISSION_DENIED']);
    }
    expect(await t.prisma.gymProfile.findUnique({ where: { gymId: world.a.gymId } })).toEqual(before);
    expect(t.storage.uploads.length).toBe(uploads);
  });

  it("refuses an org owner on another organization's gym", async () => {
    const { accessToken } = await orgLogin(t.app, world.a.orgSlug, world.a.owner.email);
    for (const [name, call] of Object.entries(settingsCalls(world.b.gymId, accessToken))) {
      const res = await call();
      expect([name, res.status]).toEqual([name, 403]);
    }
  });

  it.each(['CO_OWNER', 'ORG_ADMIN'] as const)(
    'gives an org %s no billing, not even by inviting a gym owner',
    async (role) => {
      await t.prisma.organizationMember.updateMany({
        where: { organizationId: world.a.orgId, userId: world.a.owner.userId },
        data: { role },
      });
      try {
        const { accessToken } = await orgLogin(t.app, world.a.orgSlug, world.a.owner.email);
        const billing = await api(t.app).get(`/gyms/${world.a.gymId}/subscription`, accessToken);
        expect([billing.status, billing.body.code]).toEqual([403, 'PERMISSION_DENIED']);

        const email = `qa+org-${role.toLowerCase()}-${Date.now()}@example.test`;
        const invite = await api(t.app).post(
          `/gyms/${world.a.gymId}/staff`,
          { email, fullName: 'QA Org Invite', role: 'OWNER' },
          accessToken,
        );
        expect([invite.status, invite.body.code]).toEqual([403, 'OWNER_ROLE_PROTECTED']);
        expect(await t.prisma.user.count({ where: { email } })).toBe(0);
      } finally {
        await t.prisma.organizationMember.updateMany({
          where: { organizationId: world.a.orgId, userId: world.a.owner.userId },
          data: { role: 'OWNER' },
        });
      }
    },
  );
});
