import { ListWorkoutSessionsUseCase } from './list-workout-sessions.use-case';
import type { WorkoutsRepository } from '../../infrastructure/persistence/workouts.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = {
  findMemberByUserId: jest.fn(),
  listSessions: jest.fn(),
  countSessions: jest.fn(),
} as unknown as jest.Mocked<WorkoutsRepository>;

const member: AuthenticatedUser = { type: 'gym', sub: 'user-1', gymId: 'gym-1', roles: ['MEMBER'], permissions: [] };

describe('ListWorkoutSessionsUseCase', () => {
  const useCase = new ListWorkoutSessionsUseCase(repo);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.findMemberByUserId.mockResolvedValue({ id: 'member-1', status: 'ACTIVE' } as never);
    repo.listSessions.mockResolvedValue([{ id: 'ws-1' }] as never);
    repo.countSessions.mockResolvedValue(45);
  });

  it("returns a page of the caller's own sessions with paging details", async () => {
    await expect(useCase.execute('gym-1', 3, 20, member)).resolves.toEqual({
      data: [{ id: 'ws-1' }],
      meta: { total: 45, page: 3, limit: 20, totalPages: 3 },
    });
    expect(repo.findMemberByUserId).toHaveBeenCalledWith('gym-1', 'user-1');
    expect(repo.listSessions).toHaveBeenCalledWith('member-1', 40, 20);
    expect(repo.countSessions).toHaveBeenCalledWith('member-1');
  });

  it('answers not found when the caller has no membership here', async () => {
    repo.findMemberByUserId.mockResolvedValue(null);
    await expect(useCase.execute('gym-1', 1, 20, member)).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
    expect(repo.listSessions).not.toHaveBeenCalled();
  });

  it('refuses a token for another gym before any lookup', async () => {
    await expect(useCase.execute('gym-2', 1, 20, member)).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(repo.findMemberByUserId).not.toHaveBeenCalled();
  });

  it('refuses an org token (workouts belong to members)', async () => {
    const owner: AuthenticatedUser = { type: 'org', sub: 'o-1', organizationId: 'org-1', orgRole: 'OWNER' };
    await expect(useCase.execute('gym-1', 1, 20, owner)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
