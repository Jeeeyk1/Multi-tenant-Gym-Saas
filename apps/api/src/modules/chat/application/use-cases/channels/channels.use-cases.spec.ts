import { Logger } from '@nestjs/common';
import { ListChannelsUseCase } from './list-channels.use-case';
import { CreateChannelUseCase } from './create-channel.use-case';
import { UpdateChannelUseCase } from './update-channel.use-case';
import { ArchiveChannelUseCase, RestoreChannelUseCase } from './archive-channel.use-case';
import { JoinChannelUseCase } from './join-channel.use-case';
import { CancelJoinRequestUseCase } from './cancel-join-request.use-case';
import { LeaveChannelUseCase } from './leave-channel.use-case';
import { ListJoinRequestsUseCase } from './list-join-requests.use-case';
import { DecideJoinRequestUseCase } from './decide-join-request.use-case';
import type { ChannelRow, ChannelsRepository } from '../../../infrastructure/persistence/channels.repository';
import type { ChatSessionsService } from '../../chat-sessions.service';
import type { ChannelJoinNotifier } from '../../channel-join-notifier';
import type { GymAuthUser } from '../../../../../common/types/auth.types';
import { JoinRequestStatus } from '../../../../../common/enums';
import { MAX_ACTIVE_CHANNELS } from '../../../domain/channel-rules';

const repo = {
  listChannels: jest.fn(),
  countActiveChannels: jest.fn(),
  findChannel: jest.fn(),
  findChannelByName: jest.fn(),
  createChannel: jest.fn(),
  updateChannel: jest.fn(),
  setArchivedAt: jest.fn(),
  memberCounts: jest.fn(),
  memberships: jest.fn(),
  unreadCounts: jest.fn(),
  isMember: jest.fn(),
  addMember: jest.fn(),
  removeMember: jest.fn(),
  latestRequests: jest.fn(),
  findPendingRequest: jest.fn(),
  createRequest: jest.fn(),
  cancelPendingRequest: jest.fn(),
  pendingRequests: jest.fn(),
  findRequest: jest.fn(),
  approveRequest: jest.fn(),
  declineRequest: jest.fn(),
  findPushTargets: jest.fn(),
} as unknown as jest.Mocked<ChannelsRepository>;
const sessions = {
  removeFromChannel: jest.fn(),
  closeChannel: jest.fn(),
  announceJoinDecision: jest.fn(),
} as unknown as jest.Mocked<ChatSessionsService>;
const notifier = { notifyApproved: jest.fn() } as unknown as jest.Mocked<ChannelJoinNotifier>;

const member: GymAuthUser = { type: 'gym', sub: 'u-member', gymId: 'gym-1', roles: ['MEMBER'], permissions: [] };
const trainer: GymAuthUser = { type: 'gym', sub: 'u-trainer', gymId: 'gym-1', roles: ['TRAINER'], permissions: ['chat.manage'] };
const staff: GymAuthUser = { type: 'gym', sub: 'u-staff', gymId: 'gym-1', roles: ['STAFF'], permissions: ['chat.manage', 'chat.channels.manage'] };
const otherGymStaff: GymAuthUser = { ...staff, gymId: 'gym-2' };

const created = new Date('2026-12-01T10:00:00Z');
const row = (over: Partial<ChannelRow> = {}): ChannelRow => ({
  id: 'ch-1',
  name: 'Run club',
  description: null,
  isDefault: false,
  requiresApproval: false,
  archivedAt: null,
  createdAt: created,
  ...over,
});
const general = row({ id: 'ch-general', name: 'General', isDefault: true });

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
});

describe('ListChannelsUseCase', () => {
  const list = (caller: GymAuthUser = member, opts?: { archived?: boolean }) => new ListChannelsUseCase(repo).execute('gym-1', caller, opts);

  beforeEach(() => {
    repo.listChannels.mockResolvedValue([general, row(), row({ id: 'ch-2', name: 'Yoga', requiresApproval: true }), row({ id: 'ch-3', name: 'Lifters', requiresApproval: true })]);
    repo.memberCounts.mockResolvedValue(new Map([['ch-general', 30], ['ch-1', 4]]));
    repo.memberships.mockResolvedValue(new Map([['ch-general', { lastReadAt: created }], ['ch-1', { lastReadAt: created }]]));
    repo.unreadCounts.mockResolvedValue(new Map([['ch-general', 3], ['ch-2', 9]]));
    repo.latestRequests.mockResolvedValue(
      new Map([
        ['ch-2', { id: 'rq-2', conversationId: 'ch-2', status: JoinRequestStatus.PENDING, createdAt: created, decidedAt: null }],
        ['ch-3', { id: 'rq-3', conversationId: 'ch-3', status: JoinRequestStatus.DECLINED, createdAt: created, decidedAt: created }],
      ]),
    );
  });

  it('shows where the member stands in each channel', async () => {
    const channels = await list();
    expect(repo.listChannels).toHaveBeenCalledWith('gym-1', { archived: false });
    expect(channels.map((c) => [c.id, c.joined, c.joinRequest?.status ?? null, c.unreadCount, c.memberCount])).toEqual([
      ['ch-general', true, null, 3, 30],
      ['ch-1', true, null, 0, 4],
      // Unread only counts for channels they're in.
      ['ch-2', false, JoinRequestStatus.PENDING, 0, 0],
      ['ch-3', false, JoinRequestStatus.DECLINED, 0, 0],
    ]);
    expect(channels[0]).toMatchObject({ name: 'General', isDefault: true, archived: false, lastReadAt: created });
  });

  it('counts General as joined before the member has opened it', async () => {
    repo.memberships.mockResolvedValue(new Map());
    const [first] = await list();
    expect(first).toMatchObject({ id: 'ch-general', joined: true, unreadCount: 0, lastReadAt: null });
  });

  it('shows moderators in every channel', async () => {
    const channels = await list(trainer);
    expect(channels.every((c) => c.joined && c.joinRequest === null)).toBe(true);
  });

  it('lists archived channels only for staff who manage channels', async () => {
    await expect(list(member, { archived: true })).rejects.toMatchObject({ statusCode: 403 });
    await expect(list(trainer, { archived: true })).rejects.toMatchObject({ statusCode: 403 });
    await list(staff, { archived: true });
    expect(repo.listChannels).toHaveBeenCalledWith('gym-1', { archived: true });
  });

  it("refuses another gym's token", async () => {
    await expect(new ListChannelsUseCase(repo).execute('gym-1', otherGymStaff)).rejects.toMatchObject({ statusCode: 403 });
    expect(repo.listChannels).not.toHaveBeenCalled();
  });
});

describe('CreateChannelUseCase', () => {
  const create = (input: { name: string; description?: string; requiresApproval?: boolean }, caller: GymAuthUser = staff) =>
    new CreateChannelUseCase(repo).execute('gym-1', input, caller);

  beforeEach(() => {
    repo.countActiveChannels.mockResolvedValue(1);
    repo.findChannelByName.mockResolvedValue(null);
    repo.createChannel.mockImplementation(async (input) => row({ name: input.name, description: input.description, requiresApproval: input.requiresApproval }));
  });

  it('creates a channel with a cleaned name and description', async () => {
    const channel = await create({ name: '  Run   club ', description: '  Sunday runs  ', requiresApproval: true });
    expect(repo.findChannelByName).toHaveBeenCalledWith('gym-1', 'Run club');
    expect(repo.createChannel).toHaveBeenCalledWith({
      gymId: 'gym-1',
      name: 'Run club',
      description: 'Sunday runs',
      requiresApproval: true,
      createdBy: 'u-staff',
    });
    expect(channel).toEqual({
      id: 'ch-1',
      name: 'Run club',
      description: 'Sunday runs',
      isDefault: false,
      requiresApproval: true,
      archived: false,
      createdAt: created,
    });
  });

  it('is open by default and stores an empty description as none', async () => {
    await create({ name: 'Yoga', description: '   ' });
    expect(repo.createChannel).toHaveBeenCalledWith(expect.objectContaining({ description: null, requiresApproval: false }));
  });

  it('refuses a name that is too short or too long once trimmed', async () => {
    await expect(create({ name: ' a ' })).rejects.toMatchObject({ code: 'CHANNEL_NAME_INVALID', statusCode: 422 });
    await expect(create({ name: 'x'.repeat(41) })).rejects.toMatchObject({ code: 'CHANNEL_NAME_INVALID' });
    expect(repo.createChannel).not.toHaveBeenCalled();
  });

  it('refuses a description over 200 characters', async () => {
    await expect(create({ name: 'Yoga', description: 'x'.repeat(201) })).rejects.toMatchObject({ code: 'CHANNEL_DESCRIPTION_INVALID' });
  });

  it('refuses a name already used in this gym, ignoring case', async () => {
    repo.findChannelByName.mockResolvedValue({ id: 'ch-old' });
    await expect(create({ name: 'GENERAL' })).rejects.toMatchObject({ code: 'CHANNEL_NAME_TAKEN', statusCode: 409 });
    expect(repo.createChannel).not.toHaveBeenCalled();
  });

  it('refuses a name taken between the check and the insert', async () => {
    repo.createChannel.mockResolvedValue(null);
    await expect(create({ name: 'Yoga' })).rejects.toMatchObject({ code: 'CHANNEL_NAME_TAKEN' });
  });

  it('stops at the channel limit', async () => {
    repo.countActiveChannels.mockResolvedValue(MAX_ACTIVE_CHANNELS);
    await expect(create({ name: 'Yoga' })).rejects.toMatchObject({ code: 'CHANNEL_LIMIT_REACHED' });
  });

  it('needs chat.channels.manage (members and trainers get 403) and the caller gym', async () => {
    await expect(create({ name: 'Yoga' }, member)).rejects.toMatchObject({ code: 'PERMISSION_DENIED', statusCode: 403 });
    await expect(create({ name: 'Yoga' }, trainer)).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
    await expect(create({ name: 'Yoga' }, otherGymStaff)).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(repo.createChannel).not.toHaveBeenCalled();
  });
});

describe('UpdateChannelUseCase', () => {
  const update = (input: { name?: string; description?: string | null; requiresApproval?: boolean }, caller: GymAuthUser = staff) =>
    new UpdateChannelUseCase(repo, sessions, notifier).execute('gym-1', 'ch-1', input, caller);

  beforeEach(() => {
    repo.findChannel.mockResolvedValue(row({ requiresApproval: true, description: 'Old' }));
    repo.findChannelByName.mockResolvedValue(null);
    repo.updateChannel.mockImplementation(async (_id, data) => ({
      channel: row({ requiresApproval: true, description: 'Old', ...data }),
      admittedUserIds: [],
    }));
  });

  it('renames, checking the name against the other channels', async () => {
    await expect(update({ name: 'Trail runners' })).resolves.toMatchObject({ name: 'Trail runners' });
    expect(repo.findChannelByName).toHaveBeenCalledWith('gym-1', 'Trail runners', 'ch-1');
    expect(repo.updateChannel).toHaveBeenCalledWith('ch-1', { name: 'Trail runners' }, undefined);
  });

  it('refuses a name another channel has', async () => {
    repo.findChannelByName.mockResolvedValue({ id: 'ch-9' });
    await expect(update({ name: 'Yoga' })).rejects.toMatchObject({ code: 'CHANNEL_NAME_TAKEN' });
    expect(repo.updateChannel).not.toHaveBeenCalled();
  });

  it('clears the description with null or an empty string', async () => {
    await update({ description: '' });
    expect(repo.updateChannel).toHaveBeenCalledWith('ch-1', { description: null }, undefined);
  });

  it('lets everyone waiting in when approval is switched off, and tells each of them', async () => {
    repo.updateChannel.mockResolvedValue({ channel: row({ requiresApproval: false }), admittedUserIds: ['u-a', 'u-b'] });
    await update({ requiresApproval: false });
    expect(repo.updateChannel).toHaveBeenCalledWith('ch-1', { requiresApproval: false }, 'u-staff');
    for (const userId of ['u-a', 'u-b']) {
      expect(sessions.announceJoinDecision).toHaveBeenCalledWith('gym-1', userId, { conversationId: 'ch-1', status: JoinRequestStatus.APPROVED });
      expect(notifier.notifyApproved).toHaveBeenCalledWith('gym-1', userId, { id: 'ch-1', name: 'Run club' });
    }
    expect(notifier.notifyApproved).toHaveBeenCalledTimes(2);
  });

  it('tells nobody when there was no one waiting, or approval stays on', async () => {
    await update({ requiresApproval: false });
    await update({ name: 'Trail runners' });
    expect(sessions.announceJoinDecision).not.toHaveBeenCalled();
    expect(notifier.notifyApproved).not.toHaveBeenCalled();
  });

  it('changes nothing when nothing differs', async () => {
    await expect(update({ name: 'Run club', requiresApproval: true })).resolves.toMatchObject({ name: 'Run club' });
    expect(repo.updateChannel).not.toHaveBeenCalled();
  });

  it('lets General be renamed but never need approval', async () => {
    repo.findChannel.mockResolvedValue(general);
    await expect(update({ requiresApproval: true })).rejects.toMatchObject({ code: 'DEFAULT_CHANNEL_ALWAYS_OPEN', statusCode: 422 });
    await update({ name: 'Everyone' });
    expect(repo.updateChannel).toHaveBeenCalledWith('ch-1', { name: 'Everyone' }, undefined);
  });

  it("returns 404 for another gym's channel (looked up with the gym)", async () => {
    repo.findChannel.mockResolvedValue(null);
    await expect(update({ name: 'Yoga' })).rejects.toMatchObject({ code: 'CHANNEL_NOT_FOUND', statusCode: 404 });
    expect(repo.findChannel).toHaveBeenCalledWith('ch-1', 'gym-1');
  });

  it('refuses edits to an archived channel', async () => {
    repo.findChannel.mockResolvedValue(row({ archivedAt: created }));
    await expect(update({ name: 'Yoga' })).rejects.toMatchObject({ code: 'CHANNEL_ARCHIVED' });
  });

  it('needs chat.channels.manage', async () => {
    await expect(update({ name: 'Yoga' }, member)).rejects.toMatchObject({ statusCode: 403 });
    expect(repo.findChannel).not.toHaveBeenCalled();
  });
});

describe('ArchiveChannelUseCase / RestoreChannelUseCase', () => {
  const archive = (caller: GymAuthUser = staff) => new ArchiveChannelUseCase(repo, sessions).execute('gym-1', 'ch-1', caller);
  const restore = (caller: GymAuthUser = staff) => new RestoreChannelUseCase(repo).execute('gym-1', 'ch-1', caller);

  it('archives a channel and empties its live room', async () => {
    repo.findChannel.mockResolvedValue(row());
    repo.setArchivedAt.mockResolvedValue(row({ archivedAt: created }));
    await expect(archive()).resolves.toMatchObject({ archived: true });
    expect(repo.setArchivedAt).toHaveBeenCalledWith('ch-1', expect.any(Date));
    expect(sessions.closeChannel).toHaveBeenCalledWith('ch-1');
  });

  it('never archives General', async () => {
    repo.findChannel.mockResolvedValue(general);
    await expect(archive()).rejects.toMatchObject({ code: 'CANNOT_ARCHIVE_DEFAULT_CHANNEL', statusCode: 422 });
    expect(repo.setArchivedAt).not.toHaveBeenCalled();
  });

  it('changes nothing when already archived', async () => {
    repo.findChannel.mockResolvedValue(row({ archivedAt: created }));
    await expect(archive()).resolves.toMatchObject({ archived: true });
    expect(repo.setArchivedAt).not.toHaveBeenCalled();
  });

  it('restores an archived channel, within the channel limit', async () => {
    repo.findChannel.mockResolvedValue(row({ archivedAt: created }));
    repo.countActiveChannels.mockResolvedValue(MAX_ACTIVE_CHANNELS);
    await expect(restore()).rejects.toMatchObject({ code: 'CHANNEL_LIMIT_REACHED' });
    repo.countActiveChannels.mockResolvedValue(3);
    repo.setArchivedAt.mockResolvedValue(row());
    await expect(restore()).resolves.toMatchObject({ archived: false });
    expect(repo.setArchivedAt).toHaveBeenCalledWith('ch-1', null);
  });

  it("404s for another gym's channel and 403s without the permission", async () => {
    repo.findChannel.mockResolvedValue(null);
    await expect(archive()).rejects.toMatchObject({ code: 'CHANNEL_NOT_FOUND' });
    await expect(restore()).rejects.toMatchObject({ code: 'CHANNEL_NOT_FOUND' });
    await expect(archive(trainer)).rejects.toMatchObject({ statusCode: 403 });
    await expect(restore(member)).rejects.toMatchObject({ statusCode: 403 });
  });
});

describe('JoinChannelUseCase', () => {
  const join = (caller: GymAuthUser = member) => new JoinChannelUseCase(repo).execute('gym-1', 'ch-1', caller);
  const request = { id: 'rq-1', status: JoinRequestStatus.PENDING, createdAt: created, decidedAt: null };

  beforeEach(() => repo.isMember.mockResolvedValue(false));

  it('joins an open channel straight away', async () => {
    repo.findChannel.mockResolvedValue(row());
    await expect(join()).resolves.toEqual({ joined: true, joinRequest: null });
    expect(repo.addMember).toHaveBeenCalledWith('ch-1', 'u-member');
    expect(repo.createRequest).not.toHaveBeenCalled();
  });

  it('asks to join a channel that needs approval', async () => {
    repo.findChannel.mockResolvedValue(row({ requiresApproval: true }));
    repo.createRequest.mockResolvedValue(request);
    await expect(join()).resolves.toEqual({ joined: false, joinRequest: request });
    expect(repo.createRequest).toHaveBeenCalledWith({ gymId: 'gym-1', channelId: 'ch-1', userId: 'u-member' });
    expect(repo.addMember).not.toHaveBeenCalled();
  });

  it('lets a moderator into an approval channel without waiting', async () => {
    repo.findChannel.mockResolvedValue(row({ requiresApproval: true }));
    await expect(join(trainer)).resolves.toEqual({ joined: true, joinRequest: null });
    expect(repo.addMember).toHaveBeenCalledWith('ch-1', 'u-trainer');
  });

  it('changes nothing for someone already in the channel', async () => {
    repo.findChannel.mockResolvedValue(row({ requiresApproval: true }));
    repo.isMember.mockResolvedValue(true);
    await expect(join()).resolves.toEqual({ joined: true, joinRequest: null });
    expect(repo.addMember).not.toHaveBeenCalled();
    expect(repo.createRequest).not.toHaveBeenCalled();
  });

  it("404s for another gym's channel and an archived one", async () => {
    repo.findChannel.mockResolvedValue(null);
    await expect(join()).rejects.toMatchObject({ code: 'CHANNEL_NOT_FOUND', statusCode: 404 });
    repo.findChannel.mockResolvedValue(row({ archivedAt: created }));
    await expect(join()).rejects.toMatchObject({ code: 'CHANNEL_NOT_FOUND' });
    await expect(new JoinChannelUseCase(repo).execute('gym-1', 'ch-1', { ...member, gymId: 'gym-2' })).rejects.toMatchObject({
      code: 'GYM_ACCESS_DENIED',
    });
  });
});

describe('CancelJoinRequestUseCase', () => {
  const cancel = () => new CancelJoinRequestUseCase(repo).execute('gym-1', 'ch-1', member);

  it('withdraws a pending request', async () => {
    repo.findChannel.mockResolvedValue(row({ requiresApproval: true }));
    repo.cancelPendingRequest.mockResolvedValue(true);
    await expect(cancel()).resolves.toBeUndefined();
    expect(repo.cancelPendingRequest).toHaveBeenCalledWith('ch-1', 'u-member');
  });

  it('404s when there is no pending request or no such channel in this gym', async () => {
    repo.findChannel.mockResolvedValue(row());
    repo.cancelPendingRequest.mockResolvedValue(false);
    await expect(cancel()).rejects.toMatchObject({ code: 'JOIN_REQUEST_NOT_FOUND' });
    repo.findChannel.mockResolvedValue(null);
    await expect(cancel()).rejects.toMatchObject({ code: 'CHANNEL_NOT_FOUND' });
  });
});

describe('LeaveChannelUseCase', () => {
  const leave = () => new LeaveChannelUseCase(repo, sessions).execute('gym-1', 'ch-1', member);

  it('leaves a channel and stops its live messages', async () => {
    repo.findChannel.mockResolvedValue(row());
    await expect(leave()).resolves.toBeUndefined();
    expect(repo.removeMember).toHaveBeenCalledWith('ch-1', 'u-member');
    expect(sessions.removeFromChannel).toHaveBeenCalledWith('gym-1', 'u-member', 'ch-1');
  });

  it('never leaves General', async () => {
    repo.findChannel.mockResolvedValue(general);
    await expect(leave()).rejects.toMatchObject({ code: 'CANNOT_LEAVE_DEFAULT_CHANNEL', statusCode: 422 });
    expect(repo.removeMember).not.toHaveBeenCalled();
  });

  it("404s for another gym's channel", async () => {
    repo.findChannel.mockResolvedValue(null);
    await expect(leave()).rejects.toMatchObject({ code: 'CHANNEL_NOT_FOUND' });
    expect(repo.findChannel).toHaveBeenCalledWith('ch-1', 'gym-1');
  });
});

describe('ListJoinRequestsUseCase', () => {
  const list = (query: { page?: number; limit?: number; channelId?: string } = {}, caller: GymAuthUser = staff) =>
    new ListJoinRequestsUseCase(repo).execute('gym-1', query, caller);

  it('lists pending requests a page at a time', async () => {
    repo.pendingRequests.mockResolvedValue({
      rows: [{ id: 'rq-1', createdAt: created, user: { id: 'u-member', fullName: 'Ana' }, conversation: { id: 'ch-1', name: 'Yoga' } }],
      total: 21,
    });
    await expect(list({ page: 2 })).resolves.toEqual({
      data: [{ id: 'rq-1', createdAt: created, user: { id: 'u-member', fullName: 'Ana' }, channel: { id: 'ch-1', name: 'Yoga' } }],
      meta: { total: 21, page: 2, limit: 20, totalPages: 2 },
    });
    expect(repo.pendingRequests).toHaveBeenCalledWith('gym-1', { skip: 20, take: 20, channelId: undefined });
  });

  it("filters by a channel in this gym, and 404s for another gym's channel", async () => {
    repo.findChannel.mockResolvedValue(null);
    await expect(list({ channelId: 'ch-x' })).rejects.toMatchObject({ code: 'CHANNEL_NOT_FOUND' });
    expect(repo.pendingRequests).not.toHaveBeenCalled();
  });

  it('needs chat.channels.manage', async () => {
    await expect(list({}, trainer)).rejects.toMatchObject({ statusCode: 403 });
    await expect(list({}, member)).rejects.toMatchObject({ statusCode: 403 });
  });
});

describe('DecideJoinRequestUseCase', () => {
  const decide = (decision: JoinRequestStatus.APPROVED | JoinRequestStatus.DECLINED, caller: GymAuthUser = staff) =>
    new DecideJoinRequestUseCase(repo, sessions, notifier).execute('gym-1', 'rq-1', decision, caller);
  const pending = { id: 'rq-1', conversationId: 'ch-1', userId: 'u-member', status: JoinRequestStatus.PENDING, conversation: { archivedAt: null, name: 'Runners' } };

  beforeEach(() => repo.findRequest.mockResolvedValue(pending));

  it('approves: the person joins and their app is told', async () => {
    repo.approveRequest.mockResolvedValue(true);
    await expect(decide(JoinRequestStatus.APPROVED)).resolves.toEqual({ id: 'rq-1', status: JoinRequestStatus.APPROVED });
    expect(repo.findRequest).toHaveBeenCalledWith('rq-1', 'gym-1');
    expect(repo.approveRequest).toHaveBeenCalledWith(pending, 'u-staff');
    expect(sessions.announceJoinDecision).toHaveBeenCalledWith('gym-1', 'u-member', { conversationId: 'ch-1', status: JoinRequestStatus.APPROVED });
    expect(notifier.notifyApproved).toHaveBeenCalledWith('gym-1', 'u-member', { id: 'ch-1', name: 'Runners' });
  });

  it('declines', async () => {
    repo.declineRequest.mockResolvedValue(true);
    await expect(decide(JoinRequestStatus.DECLINED)).resolves.toEqual({ id: 'rq-1', status: JoinRequestStatus.DECLINED });
    expect(repo.declineRequest).toHaveBeenCalledWith('rq-1', 'u-staff');
    expect(repo.approveRequest).not.toHaveBeenCalled();
    expect(notifier.notifyApproved).not.toHaveBeenCalled();
  });

  it('refuses a request that was already decided, also when it happens in the meantime', async () => {
    repo.findRequest.mockResolvedValue({ ...pending, status: JoinRequestStatus.DECLINED });
    await expect(decide(JoinRequestStatus.APPROVED)).rejects.toMatchObject({ code: 'JOIN_REQUEST_ALREADY_DECIDED', statusCode: 409 });
    repo.findRequest.mockResolvedValue(pending);
    repo.approveRequest.mockResolvedValue(false);
    await expect(decide(JoinRequestStatus.APPROVED)).rejects.toMatchObject({ code: 'JOIN_REQUEST_ALREADY_DECIDED' });
    expect(sessions.announceJoinDecision).not.toHaveBeenCalled();
    expect(notifier.notifyApproved).not.toHaveBeenCalled();
  });

  it('refuses requests for an archived channel', async () => {
    repo.findRequest.mockResolvedValue({ ...pending, conversation: { archivedAt: created, name: 'Runners' } });
    await expect(decide(JoinRequestStatus.APPROVED)).rejects.toMatchObject({ code: 'CHANNEL_ARCHIVED' });
  });

  it("404s for another gym's request and 403s without the permission", async () => {
    repo.findRequest.mockResolvedValue(null);
    await expect(decide(JoinRequestStatus.APPROVED)).rejects.toMatchObject({ code: 'JOIN_REQUEST_NOT_FOUND', statusCode: 404 });
    await expect(decide(JoinRequestStatus.APPROVED, trainer)).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
    await expect(decide(JoinRequestStatus.DECLINED, otherGymStaff)).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
  });
});
