import { randomBytes } from 'node:crypto';
import { MemberStatus } from '../../src/common/enums';
import { createTestApp, TestApp } from './support/test-app';
import { buildWorld, World } from './support/world';
import { api, gymLogin, orgLogin } from './support/http';

/**
 * Member-only routes, status changes that race, the gym QR self check-in, path ids and input bounds.
 */
describe('Member routes and input bounds', () => {
  let t: TestApp;
  let world: World;
  const tokens: Record<string, string> = {};

  beforeAll(async () => {
    t = await createTestApp();
    world = await buildWorld(t.prisma);
    tokens.member = (await gymLogin(t.app, world.a.gymCode, world.a.member1.email)).accessToken;
    tokens.staff = (await gymLogin(t.app, world.a.gymCode, world.a.staff.email)).accessToken;
    tokens.owner = (await gymLogin(t.app, world.a.gymCode, world.a.owner.email)).accessToken;
    tokens.orgOwner = (await orgLogin(t.app, world.a.orgSlug, world.a.owner.email)).accessToken;
  });
  afterAll(() => t.close());

  const memberPath = (path: string) => `/gyms/${world.a.gymId}/members/${world.a.member1.memberId}${path}`;

  describe("a member's nutrition and AI routes", () => {
    const reads = ['/food-logs', '/ai/usage', '/ai/workout-plan', '/ai/meal-plan', '/ai/exercise-media?name=Squat'];

    it('serve the member themself', async () => {
      for (const path of ['/food-logs', '/ai/usage']) {
        const res = await api(t.app).get(memberPath(path), tokens.member);
        expect({ path, status: res.status }).toEqual({ path, status: 200 });
      }
    });

    it.each(['staff', 'owner', 'orgOwner'])('refuse a %s token, for reads and writes', async (caller) => {
      const http = api(t.app);
      for (const path of reads) {
        const res = await http.get(memberPath(path), tokens[caller]);
        expect({ path, status: res.status, code: res.body.code }).toEqual({ path, status: 403, code: 'MEMBER_ACCESS_DENIED' });
      }
      const log = await http.post(memberPath('/food-logs'), { mealName: 'Rice', calories: 200 }, tokens[caller]);
      expect(log.status).toBe(403);
      const edit = await http.patch(memberPath(`/food-logs/${world.a.foodLogId}`), { calories: 1 }, tokens[caller]);
      expect(edit.status).toBe(403);
      const remove = await http.delete(memberPath(`/food-logs/${world.a.foodLogId}`), tokens[caller]);
      expect(remove.status).toBe(403);
      expect(await t.prisma.memberFoodLog.count({ where: { id: world.a.foodLogId } })).toBe(1);
    });

    it.each(['staff', 'owner', 'orgOwner'])("refuse a %s token on the member's fitness profile and weight logs", async (caller) => {
      const http = api(t.app);
      const calls = [
        ['GET /profile', await http.get(memberPath('/profile'), tokens[caller])],
        ['PATCH /profile', await http.patch(memberPath('/profile'), { age: 30 }, tokens[caller])],
        ['GET /weight-logs', await http.get(memberPath('/weight-logs'), tokens[caller])],
        ['POST /weight-logs', await http.post(memberPath('/weight-logs'), { weightKg: 70 }, tokens[caller])],
      ] as const;
      for (const [route, res] of calls) {
        expect({ route, status: res.status, code: res.body.code }).toEqual({ route, status: 403, code: 'MEMBER_ACCESS_DENIED' });
      }
    });

    it("serve the member's own fitness profile and weight logs", async () => {
      const http = api(t.app);
      expect((await http.get(memberPath('/weight-logs'), tokens.member)).status).toBe(200);
      expect((await http.post(memberPath('/weight-logs'), { weightKg: 70 }, tokens.member)).status).toBe(201);
      expect((await http.get(memberPath('/profile'), tokens.member)).status).toBe(200);
    });

    it("refuse another member's token", async () => {
      const other = (await gymLogin(t.app, world.a.gymCode, world.a.member2.email)).accessToken;
      expect((await api(t.app).get(memberPath('/food-logs'), other)).status).toBe(403);
    });
  });

  it('answers 409, not a lost update, when suspends race', async () => {
    const id = world.a.member2.memberId;
    const results = await Promise.all(
      Array.from({ length: 5 }, () => api(t.app).patch(`/gyms/${world.a.gymId}/members/${id}/suspend`, {}, tokens.owner)),
    );
    const statuses = results.map((r) => r.status).sort();
    expect(statuses.filter((s) => s === 200)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(4);
    await t.prisma.gymMember.update({ where: { id }, data: { status: MemberStatus.ACTIVE } });
  });

  describe('QR self check-in', () => {
    const qr = randomBytes(24).toString('hex');
    beforeAll(() => t.prisma.gym.update({ where: { id: world.a.gymId }, data: { checkinQrToken: qr } }));

    const selfScan = (qrCodeToken?: string) =>
      api(t.app).post(`/gyms/${world.a.gymId}/checkins`, { method: 'QR_SELF_SCAN', ...(qrCodeToken ? { qrCodeToken } : {}) }, tokens.member);

    it("refuses a missing code, or a code that isn't this gym's", async () => {
      const missing = await selfScan();
      expect(missing.status).toBe(403);
      expect(missing.body.code).toBe('MISSING_QR_TOKEN');
      const wrong = await selfScan(randomBytes(24).toString('hex'));
      expect(wrong.status).toBe(403);
      expect(wrong.body.code).toBe('INVALID_QR_TOKEN');
    });

    it("checks the member in with the gym's code", async () => {
      await t.prisma.checkIn.updateMany({ where: { memberId: world.a.member1.memberId, checkedOutAt: null }, data: { checkedOutAt: new Date() } });
      const res = await selfScan(qr);
      expect(res.status).toBe(201);
      expect(res.body.method).toBe('QR_SELF_SCAN');
    });
  });

  it('answers 400 INVALID_ID for a path id that is not a UUID', async () => {
    const http = api(t.app);
    for (const path of [
      `/gyms/${world.a.gymId}/members/not-a-uuid`,
      `/gyms/${world.a.gymId}/members/not-a-uuid/food-logs`,
      `/gyms/${world.a.gymId}/members/not-a-uuid/badges`,
      `/gyms/${world.a.gymId}/conversations/not-a-uuid/messages`,
    ]) {
      const res = await http.get(path, tokens.owner);
      expect({ path, status: res.status, code: res.body.code }).toEqual({ path, status: 400, code: 'INVALID_ID' });
    }
    const g = `/gyms/${world.a.gymId}`;
    const more: [string, () => Promise<{ status: number; body: { code?: string } }>][] = [
      ['PATCH channel', () => http.patch(`${g}/channels/not-a-uuid`, { requiresApproval: true }, tokens.owner)],
      ['approve join request', () => http.post(`${g}/channels/join-requests/not-a-uuid/approve`, {}, tokens.owner)],
      ['dismiss report', () => http.post(`${g}/chat/reports/not-a-uuid/dismiss`, {}, tokens.owner)],
      ['report message', () => http.post(`${g}/chat/messages/not-a-uuid/report`, { reason: 'SPAM' }, tokens.member)],
      ['unblock', () => http.delete(`${g}/chat/blocks/not-a-uuid`, tokens.member)],
      ['workout session', () => http.get(`${g}/workout-sessions/not-a-uuid`, tokens.member)],
    ];
    for (const [route, call] of more) {
      const res = await call();
      expect({ route, status: res.status, code: res.body.code }).toEqual({ route, status: 400, code: 'INVALID_ID' });
    }
  });

  it('refuses a workout in the future or more than 30 days ago', async () => {
    const hour = 3_600_000;
    const save = (startedAt: number, endedAt: number) =>
      api(t.app).post(
        `/gyms/${world.a.gymId}/workout-sessions`,
        { workoutType: 'Yoga', startedAt: new Date(startedAt).toISOString(), endedAt: new Date(endedAt).toISOString(), durationMinutes: 60 },
        tokens.member,
      );
    const future = await save(Date.now() + hour, Date.now() + 2 * hour);
    expect(future.status).toBe(422);
    expect(future.body.code).toBe('WORKOUT_IN_FUTURE');
    const old = await save(Date.now() - 31 * 24 * hour, Date.now() - 31 * 24 * hour + hour);
    expect(old.status).toBe(422);
    expect(old.body.code).toBe('WORKOUT_TOO_OLD');
  });

  it('refuses fields longer than their column', async () => {
    const http = api(t.app);
    const weight = await http.post(memberPath('/weight-logs'), { weightKg: 80, notes: 'x'.repeat(501) }, tokens.member);
    expect(weight.status).toBe(400);
    const workout = await http.post(
      `/gyms/${world.a.gymId}/workout-sessions`,
      { workoutType: 'x'.repeat(51), startedAt: new Date(Date.now() - 7_200_000).toISOString(), endedAt: new Date(Date.now() - 3_600_000).toISOString(), durationMinutes: 60 },
      tokens.member,
    );
    expect(workout.status).toBe(400);
  });
});
