import { ListBlocksUseCase } from './list-blocks.use-case';
import type { ChatSafetyRepository } from '../../infrastructure/persistence/chat-safety.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = { listBlocks: jest.fn() } as unknown as jest.Mocked<ChatSafetyRepository>;
const member: AuthenticatedUser = { type: 'gym', sub: 'u-member', gymId: 'gym-1', roles: ['MEMBER'], permissions: [] };

describe('ListBlocksUseCase', () => {
  const useCase = new ListBlocksUseCase(repo);

  beforeEach(() => jest.clearAllMocks());

  it("lists the caller's own blocks with only the name and id of each person", async () => {
    const blockedAt = new Date('2026-12-01T00:00:00Z');
    repo.listBlocks.mockResolvedValue([
      { createdAt: blockedAt, blocked: { id: 'u-2', fullName: 'Pat', email: 'pat@x.test' } },
    ] as never);

    await expect(useCase.execute('gym-1', member)).resolves.toEqual([{ userId: 'u-2', fullName: 'Pat', blockedAt }]);
    expect(repo.listBlocks).toHaveBeenCalledWith('u-member');
  });

  it('refuses a token for another gym', async () => {
    await expect(useCase.execute('gym-2', member)).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(repo.listBlocks).not.toHaveBeenCalled();
  });
});
