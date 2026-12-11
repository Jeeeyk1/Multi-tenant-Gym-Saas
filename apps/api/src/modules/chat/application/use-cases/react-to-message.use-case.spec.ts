import type { ChatRateLimits } from '../chat-rate-limits';
import { ReactToMessageUseCase } from './react-to-message.use-case';
import type { ChatRepository } from '../../infrastructure/persistence/chat.repository';

const mockLimits = { assertCanReact: jest.fn().mockResolvedValue(undefined) } as unknown as ChatRateLimits;

const mockRepo = {
  countUserReactions: jest.fn().mockResolvedValue(0),
  findConversation: jest.fn(),
  findMessageById: jest.fn(),
  findMembership: jest.fn(),
  upsertMembership: jest.fn(),
  findReaction: jest.fn(),
  addReaction: jest.fn(),
  removeReaction: jest.fn(),
} as unknown as jest.Mocked<ChatRepository>;

function makeCaller(gymId = 'gym-1') {
  return { type: 'gym' as const, sub: 'user-1', gymId, permissions: [], roles: [] };
}

function makeMessage(isDeleted = false) {
  return { id: 'msg-1', conversationId: 'conv-1', senderId: 'other', isDeleted };
}

function makeMembership() {
  return { id: 'mem-1', role: 'MEMBER', lastReadAt: new Date(), isMuted: false };
}

// A direct conversation, so membership is looked up (not created) and the "not a member" case can be tested.
const directConversation = { id: 'conv-1', gymId: 'gym-1', type: 'DIRECT', name: null, isDefault: false, isAnnouncementOnly: false, requiresApproval: false, archivedAt: null as Date | null };

describe('ReactToMessageUseCase', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockRepo.findConversation.mockResolvedValue(directConversation);
    mockRepo.findMembership.mockResolvedValue(makeMembership());
  });

  it('throws CONVERSATION_NOT_FOUND when the conversation is not in this gym', async () => {
    mockRepo.findConversation.mockResolvedValue(null);
    await expect(new ReactToMessageUseCase(mockRepo, mockLimits).execute('gym-1', 'conv-1', 'msg-1', '👍', makeCaller())).rejects.toMatchObject({
      code: 'CONVERSATION_NOT_FOUND',
    });
    expect(mockRepo.findMessageById).not.toHaveBeenCalled();
  });

  it('throws CHANNEL_ARCHIVED in an archived channel, even for a moderator', async () => {
    mockRepo.findConversation.mockResolvedValue({ ...directConversation, type: 'COMMUNITY', archivedAt: new Date() });
    mockRepo.upsertMembership.mockResolvedValue(makeMembership());
    const moderator = { ...makeCaller(), permissions: ['chat.manage'] };
    await expect(new ReactToMessageUseCase(mockRepo, mockLimits).execute('gym-1', 'conv-1', 'msg-1', '👍', moderator)).rejects.toMatchObject({
      code: 'CHANNEL_ARCHIVED',
    });
    expect(mockRepo.addReaction).not.toHaveBeenCalled();
  });

  it('adds a reaction when none exists', async () => {
    mockRepo.findMessageById.mockResolvedValue(makeMessage());
    mockRepo.findMembership.mockResolvedValue(makeMembership());
    mockRepo.findReaction.mockResolvedValue(null);
    mockRepo.addReaction.mockResolvedValue(undefined as any);

    const uc = new ReactToMessageUseCase(mockRepo, mockLimits);
    const result = await uc.execute('gym-1', 'conv-1', 'msg-1', '👍', makeCaller());

    expect(mockRepo.addReaction).toHaveBeenCalledWith('msg-1', 'user-1', '👍');
    expect(mockRepo.removeReaction).not.toHaveBeenCalled();
    expect(result).toEqual({ action: 'added', emoji: '👍' });
  });

  it('removes a reaction when it already exists (toggle)', async () => {
    mockRepo.findMessageById.mockResolvedValue(makeMessage());
    mockRepo.findMembership.mockResolvedValue(makeMembership());
    mockRepo.findReaction.mockResolvedValue({ id: 'rxn-1' });
    mockRepo.removeReaction.mockResolvedValue(undefined as any);

    const uc = new ReactToMessageUseCase(mockRepo, mockLimits);
    const result = await uc.execute('gym-1', 'conv-1', 'msg-1', '👍', makeCaller());

    expect(mockRepo.removeReaction).toHaveBeenCalledWith('msg-1', 'user-1', '👍');
    expect(mockRepo.addReaction).not.toHaveBeenCalled();
    expect(result).toEqual({ action: 'removed', emoji: '👍' });
  });

  it('throws GYM_ACCESS_DENIED when caller belongs to a different gym', async () => {
    const uc = new ReactToMessageUseCase(mockRepo, mockLimits);
    await expect(
      uc.execute('gym-1', 'conv-1', 'msg-1', '👍', makeCaller('other-gym')),
    ).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
  });

  it('throws MESSAGE_NOT_FOUND when message does not exist', async () => {
    mockRepo.findMessageById.mockResolvedValue(null);

    const uc = new ReactToMessageUseCase(mockRepo, mockLimits);
    await expect(
      uc.execute('gym-1', 'conv-1', 'msg-1', '👍', makeCaller()),
    ).rejects.toMatchObject({ code: 'MESSAGE_NOT_FOUND' });
  });

  it('throws MESSAGE_NOT_FOUND when message is deleted', async () => {
    mockRepo.findMessageById.mockResolvedValue(makeMessage(true));

    const uc = new ReactToMessageUseCase(mockRepo, mockLimits);
    await expect(
      uc.execute('gym-1', 'conv-1', 'msg-1', '👍', makeCaller()),
    ).rejects.toMatchObject({ code: 'MESSAGE_NOT_FOUND' });
  });

  it('throws NOT_CONVERSATION_MEMBER when caller is not in the conversation', async () => {
    mockRepo.findMessageById.mockResolvedValue(makeMessage());
    mockRepo.findMembership.mockResolvedValue(null);

    const uc = new ReactToMessageUseCase(mockRepo, mockLimits);
    await expect(
      uc.execute('gym-1', 'conv-1', 'msg-1', '👍', makeCaller()),
    ).rejects.toMatchObject({ code: 'NOT_CONVERSATION_MEMBER' });
  });

  it('refuses a new emoji past the per-person cap on one message, but still lets them remove one', async () => {
    mockRepo.findMessageById.mockResolvedValue(makeMessage());
    mockRepo.findReaction.mockResolvedValue(null);
    mockRepo.countUserReactions.mockResolvedValue(6);

    const uc = new ReactToMessageUseCase(mockRepo, mockLimits);
    await expect(uc.execute('gym-1', 'conv-1', 'msg-1', '🔥', makeCaller())).rejects.toMatchObject({
      code: 'REACTION_LIMIT_REACHED',
      statusCode: 409,
    });
    expect(mockRepo.addReaction).not.toHaveBeenCalled();

    mockRepo.findReaction.mockResolvedValue({ id: 'r-1' } as never);
    await expect(uc.execute('gym-1', 'conv-1', 'msg-1', '👍', makeCaller())).resolves.toEqual({ action: 'removed', emoji: '👍' });
  });

  it('refuses anything but a single emoji', async () => {
    const uc = new ReactToMessageUseCase(mockRepo, mockLimits);
    await expect(uc.execute('gym-1', 'conv-1', 'msg-1', 'lol', makeCaller())).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    await expect(uc.execute('gym-1', 'conv-1', 'msg-1', '👍👍', makeCaller())).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(mockRepo.addReaction).not.toHaveBeenCalled();
  });

  it('counts every reaction against the per-person rate limit', async () => {
    mockRepo.findMessageById.mockResolvedValue(makeMessage());
    mockRepo.findReaction.mockResolvedValue(null);
    await new ReactToMessageUseCase(mockRepo, mockLimits).execute('gym-1', 'conv-1', 'msg-1', '👍', makeCaller());
    expect(mockLimits.assertCanReact).toHaveBeenCalledWith('user-1');
  });
});
