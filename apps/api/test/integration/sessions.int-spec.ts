import { GymStatus } from '../../src/common/enums';
import { createTestApp, TestApp } from './support/test-app';
import { buildWorld, World } from './support/world';
import { api, gymLogin } from './support/http';

describe('Sessions and renewals', () => {
  let t: TestApp;
  let world: World;

  beforeAll(async () => {
    t = await createTestApp();
    world = await buildWorld(t.prisma);
  });
  afterAll(() => t.close());

  it('refuses to refresh a session of a gym that was suspended', async () => {
    const session = await gymLogin(t.app, world.b.gymCode, world.b.staff.email);
    await t.prisma.gym.update({ where: { id: world.b.gymId }, data: { status: GymStatus.SUSPENDED } });
    try {
      const res = await api(t.app).post('/auth/refresh', { refreshToken: session.refreshToken });
      expect(res.status).toBe(401);
    } finally {
      await t.prisma.gym.update({ where: { id: world.b.gymId }, data: { status: GymStatus.ACTIVE } });
    }
  });

  it('records one of two simultaneous renewals of the same member, and answers 409 to the other', async () => {
    const owner = await gymLogin(t.app, world.a.gymCode, world.a.owner.email);
    const renew = () =>
      api(t.app).post(
        `/gyms/${world.a.gymId}/members/${world.a.member1.memberId}/renew`,
        { planId: world.a.planId, amountPaid: 1500 },
        owner.accessToken,
      );
    const before = await t.prisma.membershipRenewal.count({ where: { memberId: world.a.member1.memberId } });

    const results = await Promise.all([renew(), renew(), renew()]);
    const statuses = results.map((r) => r.status).sort();
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(2);
    expect(await t.prisma.membershipRenewal.count({ where: { memberId: world.a.member1.memberId } })).toBe(before + 1);
  });

  it('replays the first answer for a retry with the same Idempotency-Key', async () => {
    const owner = await gymLogin(t.app, world.a.gymCode, world.a.owner.email);
    const renew = () =>
      api(t.app)
        .post(`/gyms/${world.a.gymId}/members/${world.a.member2.memberId}/renew`, undefined, owner.accessToken)
        .set('Idempotency-Key', `renew-${world.tag}`)
        .send({ planId: world.a.planId, amountPaid: 1500 });

    const first = await renew();
    const retry = await renew();
    expect(first.status).toBe(201);
    expect(retry.status).toBe(201);
    expect(retry.body).toEqual(first.body);
    expect(await t.prisma.membershipRenewal.count({ where: { memberId: world.a.member2.memberId } })).toBe(1);
  });
});
