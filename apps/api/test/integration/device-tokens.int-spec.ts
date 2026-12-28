import { randomBytes } from 'node:crypto';
import { MemberStatus } from '../../src/common/enums';
import { BadgesRepository } from '../../src/modules/badges/infrastructure/persistence/badges.repository';
import { createTestApp, TestApp } from './support/test-app';
import { buildWorld, World } from './support/world';
import { api, gymLogin } from './support/http';

const pushToken = () => `ExponentPushToken[${randomBytes(8).toString('hex')}]`;

describe('Push device tokens', () => {
  let t: TestApp;
  let world: World;
  const tokens: Record<string, string> = {};

  beforeAll(async () => {
    t = await createTestApp();
    world = await buildWorld(t.prisma);
    // member1 of gym A also trains at gym B.
    await t.prisma.gymMember.create({
      data: {
        gymId: world.b.gymId,
        userId: world.a.member1.userId,
        membershipNumber: `INT-${world.tag}-X`.toUpperCase(),
        status: MemberStatus.ACTIVE,
        qrCodeToken: randomBytes(32).toString('hex'),
        expiryDate: new Date(Date.now() + 30 * 86_400_000),
      },
    });
    tokens.m1AtA = (await gymLogin(t.app, world.a.gymCode, world.a.member1.email)).accessToken;
    tokens.m1AtB = (await gymLogin(t.app, world.b.gymCode, world.a.member1.email)).accessToken;
    tokens.m2AtA = (await gymLogin(t.app, world.a.gymCode, world.a.member2.email)).accessToken;
  });
  afterAll(() => t.close());

  const register = (gymId: string, token: string, auth: string, extra: object = {}) =>
    api(t.app).post(`/gyms/${gymId}/members/me/device-token`, { token, platform: 'ios', ...extra }, auth);

  it('stores the token for the caller and the gym in the URL', async () => {
    const token = pushToken();
    expect((await register(world.a.gymId, token, tokens.m1AtA)).status).toBe(204);
    const row = await t.prisma.deviceToken.findUniqueOrThrow({ where: { token } });
    expect(row).toMatchObject({ userId: world.a.member1.userId, gymId: world.a.gymId });
  });

  it('refuses a user id in the body, so nobody can register a token for someone else', async () => {
    const res = await register(world.a.gymId, pushToken(), tokens.m1AtA, { userId: world.a.member2.userId });
    expect(res.status).toBe(400);
  });

  it('moves a token to whoever registers it next on that device', async () => {
    const token = pushToken();
    await register(world.a.gymId, token, tokens.m1AtA);
    expect((await register(world.a.gymId, token, tokens.m2AtA)).status).toBe(204);
    const row = await t.prisma.deviceToken.findUniqueOrThrow({ where: { token } });
    expect(row).toMatchObject({ userId: world.a.member2.userId, gymId: world.a.gymId });
    expect(await t.prisma.deviceToken.count({ where: { token } })).toBe(1);
  });

  it("sends a gym's pushes only to devices registered at that gym (and older tokens without a gym)", async () => {
    const atA = pushToken();
    const atB = pushToken();
    const legacy = pushToken();
    await register(world.a.gymId, atA, tokens.m1AtA);
    await register(world.b.gymId, atB, tokens.m1AtB);
    await t.prisma.deviceToken.create({ data: { userId: world.a.member1.userId, token: legacy, platform: 'ios' } });

    const repo = t.app.get(BadgesRepository);
    const memberAtB = await t.prisma.gymMember.findFirstOrThrow({
      where: { gymId: world.b.gymId, userId: world.a.member1.userId },
    });
    const forA = (await repo.findMemberPushTargets(world.a.member1.memberId))?.user.deviceTokens.map((d) => d.token);
    const forB = (await repo.findMemberPushTargets(memberAtB.id))?.user.deviceTokens.map((d) => d.token);
    expect(forA).toEqual(expect.arrayContaining([atA, legacy]));
    expect(forA).not.toContain(atB);
    expect(forB).toEqual(expect.arrayContaining([atB, legacy]));
    expect(forB).not.toContain(atA);
  });

  it("removes the caller's token on sign-out, and never someone else's", async () => {
    const mine = pushToken();
    const theirs = pushToken();
    await register(world.a.gymId, mine, tokens.m1AtA);
    await register(world.a.gymId, theirs, tokens.m2AtA);
    const unregister = (token: string, auth: string) =>
      api(t.app).delete(`/gyms/${world.a.gymId}/members/me/device-token`, auth).send({ token });

    expect((await unregister(theirs, tokens.m1AtA)).status).toBe(204);
    expect(await t.prisma.deviceToken.count({ where: { token: theirs } })).toBe(1);

    expect((await unregister(mine, tokens.m1AtA)).status).toBe(204);
    expect(await t.prisma.deviceToken.count({ where: { token: mine } })).toBe(0);
  });

  it("deletes the device's push token on POST /auth/logout, and never someone else's", async () => {
    const mine = pushToken();
    const theirs = pushToken();
    await register(world.a.gymId, mine, tokens.m1AtA);
    await register(world.a.gymId, theirs, tokens.m2AtA);
    const session = await gymLogin(t.app, world.a.gymCode, world.a.member1.email);
    const logout = (pushToken: string) =>
      api(t.app).post('/auth/logout', { refreshToken: session.refreshToken, pushToken });

    expect((await logout(theirs)).status).toBe(204);
    expect(await t.prisma.deviceToken.count({ where: { token: theirs } })).toBe(1);

    // The refresh token is revoked now; a retried sign-out still removes the caller's own token.
    expect((await logout(mine)).status).toBe(204);
    expect(await t.prisma.deviceToken.count({ where: { token: mine } })).toBe(0);
  });

  // Last: member1 stays suspended at gym A.
  it("deletes a suspended member's push tokens at that gym (and older tokens without one), not at their other gym", async () => {
    const atA = pushToken();
    const atB = pushToken();
    const legacy = pushToken();
    await register(world.a.gymId, atA, tokens.m1AtA);
    await register(world.b.gymId, atB, tokens.m1AtB);
    await t.prisma.deviceToken.create({ data: { userId: world.a.member1.userId, token: legacy, platform: 'ios' } });
    const owner = await gymLogin(t.app, world.a.gymCode, world.a.owner.email);

    const res = await api(t.app).patch(`/gyms/${world.a.gymId}/members/${world.a.member1.memberId}/suspend`, {}, owner.accessToken);
    expect(res.status).toBe(200);

    const left = await t.prisma.deviceToken.findMany({ where: { userId: world.a.member1.userId }, select: { token: true, gymId: true } });
    const leftTokens = left.map((d) => d.token);
    expect(leftTokens).toContain(atB);
    expect(leftTokens).not.toContain(atA);
    expect(leftTokens).not.toContain(legacy);
    expect(left.every((d) => d.gymId === world.b.gymId)).toBe(true);
  });
});
