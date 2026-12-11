import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { MemberStatus, SubscriptionStatus } from '../../src/common/enums';
import { createTestApp, TestApp } from './support/test-app';
import { buildWorld, World } from './support/world';
import { api, gymLogin } from './support/http';

describe('Chat socket', () => {
  let t: TestApp;
  let world: World;
  let url: string;
  const tokens: Record<string, string> = {};
  const open: Socket[] = [];

  beforeAll(async () => {
    t = await createTestApp({ listen: true });
    world = await buildWorld(t.prisma);
    const { port } = t.app.getHttpServer().address() as AddressInfo;
    url = `http://127.0.0.1:${port}/chat`;
    tokens.memberA = (await gymLogin(t.app, world.a.gymCode, world.a.member1.email)).accessToken;
    tokens.memberB = (await gymLogin(t.app, world.b.gymCode, world.b.member1.email)).accessToken;
    tokens.staffA = (await gymLogin(t.app, world.a.gymCode, world.a.staff.email)).accessToken;
  });
  afterEach(() => open.splice(0).forEach((s) => s.disconnect()));
  afterAll(() => t.close());

  /** Resolves once the server accepted the socket (it stays connected past the auth check). */
  function connect(options: { auth?: object; query?: Record<string, string> }): Promise<Socket> {
    const socket = io(url, { ...options, transports: ['websocket'], reconnection: false, forceNew: true });
    open.push(socket);
    return new Promise((resolve, reject) => {
      socket.on('error', (err: { code?: string }) => reject(new Error(err.code ?? 'error')));
      socket.on('disconnect', () => reject(new Error('disconnected')));
      socket.on('connect_error', reject);
      socket.on('connect', () => setTimeout(() => (socket.connected ? resolve(socket) : undefined), 150));
    });
  }

  const send = (socket: Socket, event: string, payload: unknown) => socket.timeout(5000).emitWithAck(event, payload);

  it('accepts the token from the handshake auth payload', async () => {
    const socket = await connect({ auth: { token: tokens.memberA } });
    await expect(send(socket, 'join', { conversationId: world.a.generalConversationId })).resolves.toEqual({ ok: true });
  });

  it('refuses a token in the query string', async () => {
    await expect(connect({ query: { token: tokens.memberA } })).rejects.toThrow('UNAUTHORIZED');
  });

  it('applies the REST message limits to socket messages', async () => {
    const socket = await connect({ auth: { token: tokens.memberA } });
    const conversationId = world.a.generalConversationId;
    await expect(send(socket, 'message.send', { conversationId, content: 'x'.repeat(4001) })).resolves.toMatchObject({
      error: 'VALIDATION_FAILED',
    });
    await expect(send(socket, 'message.send', { conversationId, content: '' })).resolves.toMatchObject({ error: 'VALIDATION_FAILED' });
    await expect(send(socket, 'message.send', { conversationId, content: 'hi', senderId: world.a.owner.userId })).resolves.toMatchObject({
      error: 'VALIDATION_FAILED',
    });
    await expect(send(socket, 'join', { conversationId: 'not-a-uuid' })).resolves.toMatchObject({ error: 'VALIDATION_FAILED' });

    const ok = await send(socket, 'message.send', JSON.stringify({ conversationId, content: 'x'.repeat(4000) }));
    expect(ok).toMatchObject({ ok: true });
  });

  it('tells a waiting member they are in when staff switch approval off', async () => {
    const http = api(t.app);
    const gym = `/gyms/${world.a.gymId}/channels`;
    const created = await http.post(gym, { name: 'Approval off test', requiresApproval: true }, tokens.staffA);
    expect(created.status).toBe(201);
    const channelId: string = created.body.id;
    expect((await http.post(`${gym}/${channelId}/join`, {}, tokens.memberA)).status).toBeLessThan(300);

    const socket = await connect({ auth: { token: tokens.memberA } });
    const event = new Promise((resolve) => socket.once('channel.request', resolve));
    expect((await http.patch(`${gym}/${channelId}`, { requiresApproval: false }, tokens.staffA)).status).toBe(200);

    await expect(event).resolves.toEqual({ conversationId: channelId, status: 'APPROVED' });
    const member = await t.prisma.conversationMember.findFirst({ where: { conversationId: channelId, userId: world.a.member1.userId } });
    expect(member).not.toBeNull();
  });

  it("does not let a member into another gym's conversation", async () => {
    const socket = await connect({ auth: { token: tokens.memberA } });
    const res = await send(socket, 'join', { conversationId: world.b.generalConversationId });
    expect(res).toMatchObject({ error: 'CONVERSATION_NOT_FOUND' });
    const sent = await send(socket, 'message.send', { conversationId: world.b.generalConversationId, content: 'hello' });
    expect(sent.error).toBeDefined();
  });

  it('answers SUBSCRIPTION_INACTIVE to socket events of a gym whose subscription is locked', async () => {
    const socket = await connect({ auth: { token: tokens.memberB } });
    await t.prisma.subscription.update({ where: { id: world.b.subscriptionId }, data: { status: SubscriptionStatus.SUSPENDED } });
    await t.redis.getClient().del(`sub:status:${world.b.gymId}`);

    const res = await send(socket, 'message.send', { conversationId: world.b.generalConversationId, content: 'hello' });
    expect(res).toMatchObject({ error: 'SUBSCRIPTION_INACTIVE' });
    expect(await t.prisma.message.count({ where: { conversationId: world.b.generalConversationId, content: 'hello' } })).toBe(0);
  });

  it('refuses a still-valid token of a member suspended since it was issued', async () => {
    const token = (await gymLogin(t.app, world.b.gymCode, world.b.member2.email)).accessToken;
    await t.prisma.gymMember.update({ where: { id: world.b.member2.memberId }, data: { status: MemberStatus.SUSPENDED } });

    await expect(connect({ auth: { token } })).rejects.toThrow('UNAUTHORIZED');
  });

  it('closes the socket when the person signs out', async () => {
    const session = await gymLogin(t.app, world.a.gymCode, world.a.member2.email);
    const socket = await connect({ auth: { token: session.accessToken } });
    const closed = new Promise<void>((resolve) => socket.on('disconnect', () => resolve()));

    expect((await api(t.app).post('/auth/logout', { refreshToken: session.refreshToken })).status).toBe(204);
    await expect(closed).resolves.toBeUndefined();
  });
});

