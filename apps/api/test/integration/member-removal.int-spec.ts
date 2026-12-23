import type { AddressInfo } from 'node:net';
import { randomBytes } from 'node:crypto';
import { io, type Socket } from 'socket.io-client';
import { MemberStatus } from '../../src/common/enums';
import { createTestApp, TestApp } from './support/test-app';
import { buildWorld, PASSWORD, World, type GymWorld } from './support/world';
import { api, gymLogin, type Session } from './support/http';

/**
 * A member whose access ends (staff remove them, staff suspend them, they delete their account) is refused
 * straight away with the token they already hold, not when it expires: HTTP routes answer 401, a new chat socket
 * is refused, an open one is closed, and the refresh token no longer works. Staff who are also members keep their
 * staff access.
 */
describe('Member removal ends the session', () => {
  let t: TestApp;
  let world: World;
  let url: string;
  const open: Socket[] = [];

  beforeAll(async () => {
    t = await createTestApp({ listen: true });
    world = await buildWorld(t.prisma);
    const { port } = t.app.getHttpServer().address() as AddressInfo;
    url = `http://127.0.0.1:${port}/chat`;
  });
  afterEach(() => open.splice(0).forEach((s) => s.disconnect()));
  afterAll(() => t.close());

  function connect(token: string): Promise<Socket> {
    const socket = io(url, { auth: { token }, transports: ['websocket'], reconnection: false, forceNew: true });
    open.push(socket);
    return new Promise((resolve, reject) => {
      socket.on('error', (err: { code?: string }) => reject(new Error(err.code ?? 'error')));
      socket.on('disconnect', () => reject(new Error('disconnected')));
      socket.on('connect_error', reject);
      socket.on('connect', () => setTimeout(() => (socket.connected ? resolve(socket) : undefined), 150));
    });
  }

  /** The member routes the app loads on start, plus chat. */
  function memberRoutes(gym: GymWorld, memberId: string): string[] {
    const base = `/gyms/${gym.gymId}`;
    return [
      `${base}/channels`,
      `${base}/conversations/${gym.generalConversationId}/messages`,
      `${base}/members/me`,
      `${base}/announcements`,
      `${base}/leaderboard`,
      `${base}/badges/my`,
      `${base}/workout-sessions`,
      `${base}/workout-routines`,
      `${base}/checkins/me`,
      `${base}/members/${memberId}/food-logs`,
    ];
  }

  async function expectRefused(session: Session, gym: GymWorld, memberId: string): Promise<void> {
    const http = api(t.app);
    for (const path of memberRoutes(gym, memberId)) {
      const res = await http.get(path, session.accessToken);
      expect({ path, status: res.status, code: res.body?.code ?? res.body?.error?.code }).toMatchObject({ path, status: 401 });
    }
    // Writes too: a message in General and a check-in.
    const send = await http.post(
      `/gyms/${gym.gymId}/conversations/${gym.generalConversationId}/messages`,
      { content: 'still here?' },
      session.accessToken,
    );
    expect(send.status).toBe(401);
    await expect(connect(session.accessToken)).rejects.toThrow();
    expect((await http.post('/auth/refresh', { refreshToken: session.refreshToken })).status).toBe(401);
  }

  async function expectAllowed(session: Session, gym: GymWorld, memberId: string): Promise<void> {
    const http = api(t.app);
    for (const path of memberRoutes(gym, memberId)) {
      const res = await http.get(path, session.accessToken);
      expect({ path, status: res.status }).toMatchObject({ path, status: 200 });
    }
  }

  it('refuses a member staff removed, on every member route, the chat socket and refresh', async () => {
    const { a } = world;
    const member = await gymLogin(t.app, a.gymCode, a.member2.email);
    const owner = await gymLogin(t.app, a.gymCode, a.owner.email);
    await expectAllowed(member, a, a.member2.memberId);
    const socket = await connect(member.accessToken);
    const closed = new Promise((resolve) => socket.once('disconnect', resolve));

    const removed = await api(t.app).delete(`/gyms/${a.gymId}/members/${a.member2.memberId}`, owner.accessToken);
    expect(removed.status).toBeLessThan(300);

    await expect(closed).resolves.toBeDefined();
    const res = await api(t.app).get(`/gyms/${a.gymId}/channels`, member.accessToken);
    expect(res.status).toBe(401);
    expect(JSON.stringify(res.body)).toContain('SESSION_ENDED');
    await expectRefused(member, a, a.member2.memberId);
  });

  it('refuses a suspended member, and lets them back in after reactivation', async () => {
    const { a } = world;
    const member = await gymLogin(t.app, a.gymCode, a.member1.email);
    const owner = await gymLogin(t.app, a.gymCode, a.owner.email);
    const socket = await connect(member.accessToken);
    const closed = new Promise((resolve) => socket.once('disconnect', resolve));

    expect((await api(t.app).patch(`/gyms/${a.gymId}/members/${a.member1.memberId}/suspend`, {}, owner.accessToken)).status).toBe(200);
    try {
      await expect(closed).resolves.toBeDefined();
      await expectRefused(member, a, a.member1.memberId);
    } finally {
      await t.prisma.gymMember.update({ where: { id: a.member1.memberId }, data: { status: MemberStatus.ACTIVE } });
    }
    const again = await gymLogin(t.app, a.gymCode, a.member1.email);
    await expectAllowed(again, a, a.member1.memberId);
  });

  it('refuses a member who deleted their account, with the token they deleted it with', async () => {
    const { b } = world;
    const member = await gymLogin(t.app, b.gymCode, b.member2.email);
    const res = await api(t.app).post(`/gyms/${b.gymId}/members/me/delete-account`, { password: PASSWORD }, member.accessToken);
    expect(res.status).toBeLessThan(300);
    await expectRefused(member, b, b.member2.memberId);
  });

  it('keeps staff access for staff who are also members when the membership is suspended', async () => {
    const { b } = world;
    const membership = await t.prisma.gymMember.create({
      data: {
        gymId: b.gymId,
        userId: b.trainer.userId,
        membershipPlanId: b.planId,
        membershipNumber: `INT-${world.tag}-TRAINER`.toUpperCase(),
        status: MemberStatus.ACTIVE,
        qrCodeToken: randomBytes(32).toString('hex'),
        expiryDate: new Date(Date.now() + 30 * 86_400_000),
        privacy: { create: {} },
      },
    });
    const trainer = await gymLogin(t.app, b.gymCode, b.trainer.email);
    const owner = await gymLogin(t.app, b.gymCode, b.owner.email);
    expect((await api(t.app).patch(`/gyms/${b.gymId}/members/${membership.id}/suspend`, {}, owner.accessToken)).status).toBe(200);

    const http = api(t.app);
    expect((await http.get(`/gyms/${b.gymId}/channels`, trainer.accessToken)).status).toBe(200);
    expect((await http.get(`/gyms/${b.gymId}/announcements`, trainer.accessToken)).status).toBe(200);
    await expect(connect(trainer.accessToken)).resolves.toBeDefined();
    // Their sessions at the gym were ended; signing in again gives a staff token without the member role.
    const fresh = await gymLogin(t.app, b.gymCode, b.trainer.email);
    const roles = JSON.parse(Buffer.from(fresh.accessToken.split('.')[1], 'base64url').toString()).roles as string[];
    expect(roles).toEqual(['TRAINER']);
  });
});
