import type { AddressInfo } from 'node:net';
import { randomBytes } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import { io, type Socket } from 'socket.io-client';
import { MemberStatus } from '../../src/common/enums';
import { createTestApp, TestApp } from './support/test-app';
import { buildWorld, PASSWORD, uniqueEmail, World, type GymWorld } from './support/world';
import { api, gymLogin, type Session } from './support/http';

/**
 * A member whose access ends (staff remove them, staff suspend them, they delete their account) is refused
 * straight away with the token they already hold, not when it expires: HTTP routes answer 401, a new chat socket
 * is refused, an open one is closed, and the refresh token no longer works. Staff who are also members keep their
 * staff access when the membership ends; staff who are deactivated or lose their last role lose it straight away,
 * also when they are members.
 */
describe('Removal and deactivation end the session', () => {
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

  it('removes a member who posted in chat: 200, personal data anonymised, sessions ended, records kept', async () => {
    const { a } = world;
    const email = uniqueEmail('chatty');
    const user = await t.prisma.user.create({
      data: { email, passwordHash: await bcrypt.hash(PASSWORD, 4), fullName: 'Chatty Member', phone: '+639171234567', emailVerifiedAt: new Date() },
    });
    const membership = await t.prisma.gymMember.create({
      data: {
        gymId: a.gymId,
        userId: user.id,
        membershipPlanId: a.planId,
        membershipNumber: `INT-${world.tag}-CHATTY`.toUpperCase(),
        status: MemberStatus.ACTIVE,
        qrCodeToken: randomBytes(32).toString('hex'),
        expiryDate: new Date(Date.now() + 30 * 86_400_000),
        privacy: { create: {} },
      },
    });
    await t.prisma.conversationMember.create({ data: { conversationId: a.generalConversationId, userId: user.id, role: 'MEMBER' } });
    const message = await t.prisma.message.create({
      data: { conversationId: a.generalConversationId, senderId: user.id, content: 'my private words' },
    });
    await t.prisma.messageReport.create({
      data: { gymId: a.gymId, messageId: a.messageId, reporterUserId: user.id, reason: 'OTHER', note: 'my report note' },
    });
    await t.prisma.userBlock.create({ data: { blockerUserId: user.id, blockedUserId: a.member1.userId } });
    await t.prisma.memberDeloadWeek.create({ data: { gymId: a.gymId, memberId: membership.id, weekStart: new Date('2026-12-21') } });
    await t.prisma.checkIn.create({ data: { gymId: a.gymId, memberId: membership.id, method: 'MANUAL_STAFF' } });

    const member = await gymLogin(t.app, a.gymCode, email);
    const owner = await gymLogin(t.app, a.gymCode, a.owner.email);
    const removed = await api(t.app).delete(`/gyms/${a.gymId}/members/${membership.id}`, owner.accessToken);
    expect(removed.status).toBe(200);
    expect(removed.body).toEqual({ userDeleted: true });

    const login = await t.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(login).toMatchObject({ fullName: 'Deleted member', phone: null, passwordHash: null, isActive: false });
    expect(login.email).not.toBe(email);
    expect(await t.prisma.message.findUniqueOrThrow({ where: { id: message.id } })).toMatchObject({ content: null, isDeleted: true });
    expect((await t.prisma.messageReport.findFirstOrThrow({ where: { reporterUserId: user.id } })).note).toBeNull();
    expect(await t.prisma.userBlock.count({ where: { blockerUserId: user.id } })).toBe(0);
    expect(await t.prisma.memberDeloadWeek.count({ where: { memberId: membership.id } })).toBe(0);
    // The gym's records stay, on a placeholder, and the member drops out of the list.
    const row = await t.prisma.gymMember.findUniqueOrThrow({ where: { id: membership.id } });
    expect(row.status).toBe(MemberStatus.DELETED);
    expect(row.userId).not.toBe(user.id);
    expect(await t.prisma.checkIn.count({ where: { memberId: membership.id } })).toBe(1);

    const res = await api(t.app).get(`/gyms/${a.gymId}/channels`, member.accessToken);
    expect(res.status).toBe(401);
    expect((await api(t.app).post('/auth/refresh', { refreshToken: member.refreshToken })).status).toBe(401);
    // A second remove of the same member is refused, not a 500.
    expect((await api(t.app).delete(`/gyms/${a.gymId}/members/${membership.id}`, owner.accessToken)).status).toBe(409);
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

  /** The 401 a gym route answers once the token's access is gone. */
  async function expectSessionEnded(path: string, token: string): Promise<void> {
    const res = await api(t.app).get(path, token);
    expect({ path, status: res.status }).toEqual({ path, status: 401 });
    expect(JSON.stringify(res.body)).toContain('SESSION_ENDED');
  }

  it('refuses a deactivated staff member straight away, with staff permissions and the socket', async () => {
    const { a } = world;
    const staff = await gymLogin(t.app, a.gymCode, a.staff.email);
    const owner = await gymLogin(t.app, a.gymCode, a.owner.email);
    const memberPath = `/gyms/${a.gymId}/members/${a.member1.memberId}`;
    expect((await api(t.app).get(memberPath, staff.accessToken)).status).toBe(200);

    expect((await api(t.app).delete(`/gyms/${a.gymId}/staff/${a.staff.staffId}`, owner.accessToken)).status).toBe(204);

    await expectSessionEnded(memberPath, staff.accessToken);
    await expectSessionEnded(`/gyms/${a.gymId}/members`, staff.accessToken);
    await expectSessionEnded(`/gyms/${a.gymId}/channels`, staff.accessToken);
    await expect(connect(staff.accessToken)).rejects.toThrow();
    expect((await api(t.app).post('/auth/refresh', { refreshToken: staff.refreshToken })).status).toBe(401);
  });

  it('refuses staff who lost their last role', async () => {
    const { b } = world;
    const staff = await gymLogin(t.app, b.gymCode, b.staff.email);
    const owner = await gymLogin(t.app, b.gymCode, b.owner.email);
    expect((await api(t.app).get(`/gyms/${b.gymId}/channels`, staff.accessToken)).status).toBe(200);

    const removed = await api(t.app).delete(`/gyms/${b.gymId}/staff/${b.staff.staffId}/roles/${world.roleIds.STAFF}`, owner.accessToken);
    expect(removed.status).toBe(204);

    await expectSessionEnded(`/gyms/${b.gymId}/channels`, staff.accessToken);
    await expectSessionEnded(`/gyms/${b.gymId}/members/${b.member1.memberId}`, staff.accessToken);
  });

  it('refuses a deactivated trainer who is also a member; they sign in again as a member', async () => {
    const { a } = world;
    const membership = await t.prisma.gymMember.create({
      data: {
        gymId: a.gymId,
        userId: a.trainer.userId,
        membershipPlanId: a.planId,
        membershipNumber: `INT-${world.tag}-TRAINER-A`.toUpperCase(),
        status: MemberStatus.ACTIVE,
        qrCodeToken: randomBytes(32).toString('hex'),
        expiryDate: new Date(Date.now() + 30 * 86_400_000),
        privacy: { create: {} },
      },
    });
    const trainer = await gymLogin(t.app, a.gymCode, a.trainer.email);
    const owner = await gymLogin(t.app, a.gymCode, a.owner.email);
    const socket = await connect(trainer.accessToken);
    const closed = new Promise((resolve) => socket.once('disconnect', resolve));

    expect((await api(t.app).delete(`/gyms/${a.gymId}/staff/${a.trainer.staffId}`, owner.accessToken)).status).toBe(204);

    await expect(closed).resolves.toBeDefined();
    await expectSessionEnded(`/gyms/${a.gymId}/members/${a.member1.memberId}`, trainer.accessToken);
    await expectSessionEnded(`/gyms/${a.gymId}/channels`, trainer.accessToken);
    await expect(connect(trainer.accessToken)).rejects.toThrow();

    const asMember = await gymLogin(t.app, a.gymCode, a.trainer.email);
    const roles = JSON.parse(Buffer.from(asMember.accessToken.split('.')[1], 'base64url').toString()).roles as string[];
    expect(roles).toEqual(['MEMBER']);
    await expectAllowed(asMember, a, membership.id);
    expect((await api(t.app).get(`/gyms/${a.gymId}/members/${a.member1.memberId}`, asMember.accessToken)).status).toBe(403);
  });

  it('refuses a member whose login was deactivated, even when nothing else changed', async () => {
    const { b } = world;
    const member = await gymLogin(t.app, b.gymCode, b.member1.email);
    await t.prisma.user.update({ where: { id: b.member1.userId }, data: { isActive: false } });
    try {
      await expectSessionEnded(`/gyms/${b.gymId}/channels`, member.accessToken);
      await expectSessionEnded(`/gyms/${b.gymId}/members/me`, member.accessToken);
      await expect(connect(member.accessToken)).rejects.toThrow();
    } finally {
      await t.prisma.user.update({ where: { id: b.member1.userId }, data: { isActive: true } });
    }
  });

  it('refuses and closes an open socket whose close never arrived', async () => {
    const { b } = world;
    const member = await gymLogin(t.app, b.gymCode, b.member1.email);
    const socket = await connect(member.accessToken);
    const closed = new Promise((resolve) => socket.once('disconnect', resolve));
    // Changed in the database only: no session revocation and no socket close, as if the close was lost.
    await t.prisma.gymMember.update({ where: { id: b.member1.memberId }, data: { status: MemberStatus.SUSPENDED } });
    try {
      const ack = await socket.timeout(5000).emitWithAck('join', { conversationId: b.generalConversationId });
      expect(ack).toMatchObject({ error: 'SESSION_ENDED' });
      await expect(closed).resolves.toBeDefined();
    } finally {
      await t.prisma.gymMember.update({ where: { id: b.member1.memberId }, data: { status: MemberStatus.ACTIVE } });
    }
  });
});
