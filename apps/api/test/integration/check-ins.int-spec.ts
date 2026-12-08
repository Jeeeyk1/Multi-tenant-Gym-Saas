import { createTestApp, TestApp } from './support/test-app';
import { buildWorld, World } from './support/world';
import { api, gymLogin } from './support/http';

describe('Check-ins', () => {
  let t: TestApp;
  let world: World;
  let staff: string;

  beforeAll(async () => {
    t = await createTestApp();
    world = await buildWorld(t.prisma);
    staff = (await gymLogin(t.app, world.a.gymCode, world.a.staff.email)).accessToken;
  });
  afterAll(() => t.close());

  const checkIn = (memberId: string) =>
    api(t.app).post(`/gyms/${world.a.gymId}/checkins`, { method: 'MANUAL_STAFF', memberId }, staff);

  it('refuses a second active check-in with 409', async () => {
    expect((await checkIn(world.a.member1.memberId)).status).toBe(201);
    const again = await checkIn(world.a.member1.memberId);
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('ALREADY_CHECKED_IN');
  });

  it('answers 409, not 500, when check-ins for one member race', async () => {
    const results = await Promise.all(Array.from({ length: 8 }, () => checkIn(world.a.member2.memberId)));
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(7);
    expect(results.filter((r) => r.status === 409).every((r) => r.body.code === 'ALREADY_CHECKED_IN')).toBe(true);
    const active = await t.prisma.checkIn.count({ where: { memberId: world.a.member2.memberId, checkedOutAt: null } });
    expect(active).toBe(1);
  });
});
