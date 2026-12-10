import { ListReportsUseCase } from './list-reports.use-case';
import type { ChatSafetyRepository } from '../../infrastructure/persistence/chat-safety.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

// Page shape and report counts are covered in chat-safety.use-cases.spec.ts; these are the edges.
const repo = { openReportQueue: jest.fn() } as unknown as jest.Mocked<ChatSafetyRepository>;
const moderator: AuthenticatedUser = { type: 'gym', sub: 'u-staff', gymId: 'gym-1', roles: ['STAFF'], permissions: ['chat.manage'] };

const message = (id: string, isDeleted = false) => ({
  id,
  content: 'buy now',
  isDeleted,
  sentAt: new Date('2026-11-27T00:00:00Z'),
  sender: { id: 'u-spammer', fullName: 'Spammer' },
  conversation: { id: 'conv-1', name: null, type: 'COMMUNITY' },
});
const group = (messageId: string, latest: Date | null = null) => ({ messageId, _count: { _all: 1 }, _max: { createdAt: latest } });

describe('ListReportsUseCase', () => {
  const useCase = new ListReportsUseCase(repo);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.openReportQueue.mockResolvedValue({ groups: [], totalMessages: 0, messages: [], reports: [] } as never);
  });

  it.each([
    [{ page: 0, limit: 500 }, { skip: 0, take: 50 }],
    [{ page: -3, limit: 0 }, { skip: 0, take: 1 }],
    [{}, { skip: 0, take: 20 }],
  ])('keeps page and limit in range (%j)', async (query, expected) => {
    await useCase.execute('gym-1', query, moderator);
    expect(repo.openReportQueue).toHaveBeenCalledWith('gym-1', expected);
  });

  it('hides the text of a message that was already deleted, and skips one removed between reads', async () => {
    repo.openReportQueue.mockResolvedValue({
      groups: [group('msg-deleted'), group('msg-gone')],
      totalMessages: 2,
      messages: [message('msg-deleted', true)],
      reports: [],
    } as never);

    const page = await useCase.execute('gym-1', {}, moderator);

    expect(page.data).toHaveLength(1);
    expect(page.data[0]).toMatchObject({ messageId: 'msg-deleted', content: null });
    expect(page.data[0].latestReportAt).toEqual(message('x').sentAt);
  });

  it('refuses another gym before reading anything', async () => {
    await expect(useCase.execute('gym-2', {}, moderator)).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(repo.openReportQueue).not.toHaveBeenCalled();
  });
});
