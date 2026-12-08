import { Logger } from '@nestjs/common';
import { ChatGateway } from './chat.gateway';

// The send handler only: live messages skip the sockets of people who blocked the sender.
describe('ChatGateway message.send', () => {
  const emit = jest.fn();
  const except = jest.fn(() => ({ emit }));
  const to = jest.fn(() => ({ except }));
  const sendMessage = { execute: jest.fn() };
  const safety = { blockerIds: jest.fn() };
  const user = { type: 'gym', sub: 'u-sender', gymId: 'gym-1', roles: ['MEMBER'], permissions: [] };
  const socket = { data: { user } };

  const gateway = () => {
    const g = new ChatGateway({} as never, {} as never, sendMessage as never, {} as never, {} as never, {} as never, { attach: jest.fn() } as never, safety as never);
    (g as unknown as { server: unknown }).server = { to };
    return g;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    sendMessage.execute.mockResolvedValue({ id: 'msg-1', content: 'hi' });
  });

  it("leaves out the rooms of people who blocked the sender", async () => {
    safety.blockerIds.mockResolvedValue(['u-x', 'u-y']);
    const ack = await gateway().handleSendMessage(socket as never, { conversationId: 'conv-1', content: 'hi' } as never);
    expect(to).toHaveBeenCalledWith('conversation:conv-1');
    expect(except).toHaveBeenCalledWith(['gym-user:gym-1:u-x', 'gym-user:gym-1:u-y']);
    expect(emit).toHaveBeenCalledWith('message.new', { id: 'msg-1', content: 'hi' });
    expect(ack).toMatchObject({ ok: true });
  });

  it('still acks a saved message when the blockers lookup fails (no duplicate resend)', async () => {
    safety.blockerIds.mockRejectedValue(new Error('db blip'));
    const ack = await gateway().handleSendMessage(socket as never, { conversationId: 'conv-1', content: 'hi' } as never);
    expect(except).toHaveBeenCalledWith([]);
    expect(ack).toMatchObject({ ok: true });
  });
});

// join: the same membership check as the REST routes, so a socket can't get into an approval channel.
describe('ChatGateway join', () => {
  const conversationId = '11111111-1111-4111-8111-111111111111';
  const repo = { findConversation: jest.fn(), findMembership: jest.fn(), upsertMembership: jest.fn() };
  const member = { type: 'gym', sub: 'u-member', gymId: 'gym-1', roles: ['MEMBER'], permissions: [] };
  const socketFor = (user: object) => ({ data: { user }, join: jest.fn() });
  const gateway = () => new ChatGateway({} as never, repo as never, {} as never, {} as never, {} as never, {} as never, { attach: jest.fn() } as never, {} as never);
  const channel = { id: conversationId, gymId: 'gym-1', type: 'COMMUNITY', isDefault: false, requiresApproval: true, archivedAt: null };

  beforeEach(() => jest.clearAllMocks());

  it('enrols everyone in General', async () => {
    repo.findConversation.mockResolvedValue({ ...channel, isDefault: true, requiresApproval: false });
    repo.upsertMembership.mockResolvedValue({ id: 'm' });
    const socket = socketFor(member);
    await expect(gateway().handleJoin(socket as never, { conversationId })).resolves.toEqual({ ok: true });
    expect(socket.join).toHaveBeenCalledWith(`conversation:${conversationId}`);
  });

  it("refuses a member who hasn't joined a channel, without enrolling them", async () => {
    repo.findConversation.mockResolvedValue(channel);
    repo.findMembership.mockResolvedValue(null);
    const socket = socketFor(member);
    await expect(gateway().handleJoin(socket as never, { conversationId })).resolves.toMatchObject({ error: 'NOT_CONVERSATION_MEMBER' });
    expect(repo.upsertMembership).not.toHaveBeenCalled();
    expect(socket.join).not.toHaveBeenCalled();
  });

  it('lets a member who joined in, and a moderator into any channel', async () => {
    repo.findConversation.mockResolvedValue(channel);
    repo.findMembership.mockResolvedValue({ id: 'm' });
    await expect(gateway().handleJoin(socketFor(member) as never, { conversationId })).resolves.toEqual({ ok: true });
    repo.upsertMembership.mockResolvedValue({ id: 'm2' });
    const moderator = { ...member, sub: 'u-staff', roles: ['STAFF'], permissions: ['chat.manage'] };
    await expect(gateway().handleJoin(socketFor(moderator) as never, { conversationId })).resolves.toEqual({ ok: true });
    expect(repo.upsertMembership).toHaveBeenCalledWith(conversationId, 'u-staff');
  });

  it('hides an archived channel from members and rejects ids that are not uuids', async () => {
    repo.findConversation.mockResolvedValue({ ...channel, archivedAt: new Date() });
    repo.findMembership.mockResolvedValue({ id: 'm' });
    await expect(gateway().handleJoin(socketFor(member) as never, { conversationId })).resolves.toMatchObject({ error: 'CONVERSATION_NOT_FOUND' });
    await expect(gateway().handleJoin(socketFor(member) as never, { conversationId: 'nope' })).resolves.toMatchObject({ error: 'CONVERSATION_NOT_FOUND' });
  });
});
