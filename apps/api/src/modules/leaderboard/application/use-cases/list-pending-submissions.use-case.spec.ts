import { ListPendingSubmissionsUseCase } from './list-pending-submissions.use-case';
import { Permission } from '../../../../common/enums';
import type { LeaderboardRepository } from '../../infrastructure/persistence/leaderboard.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = { listPendingSubmissions: jest.fn() } as unknown as jest.Mocked<LeaderboardRepository>;

const caller = (permissions: string[]): AuthenticatedUser => ({
  sub: 'user-1',
  type: 'gym',
  gymId: 'gym-1',
  roles: [],
  permissions,
});

const rows = () => [{ id: 's-1', member: { id: 'm-1', firstName: 'Ana', membershipNumber: 'GYM-0001' } }];

describe('ListPendingSubmissionsUseCase', () => {
  const useCase = new ListPendingSubmissionsUseCase(repo);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.listPendingSubmissions.mockResolvedValue(rows() as never);
  });

  it('keeps the membership number for a reviewer who may see member details', async () => {
    const result = await useCase.execute('gym-1', caller([Permission.LEADERBOARD_REVIEW, Permission.MEMBERS_DETAILS]));

    expect(repo.listPendingSubmissions).toHaveBeenCalledWith('gym-1');
    expect(result[0].member).toEqual({ id: 'm-1', firstName: 'Ana', membershipNumber: 'GYM-0001' });
  });

  it('removes the membership number for a reviewer without members.details', async () => {
    const result = await useCase.execute('gym-1', caller([Permission.LEADERBOARD_REVIEW]));

    expect(result[0].member).toEqual({ id: 'm-1', firstName: 'Ana' });
  });

  it('refuses a caller without leaderboard.review, and another gym', async () => {
    await expect(useCase.execute('gym-1', caller([Permission.MEMBERS_DETAILS]))).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    await expect(useCase.execute('gym-2', caller([Permission.LEADERBOARD_REVIEW]))).rejects.toMatchObject({
      code: 'GYM_ACCESS_DENIED',
    });
    expect(repo.listPendingSubmissions).not.toHaveBeenCalled();
  });
});
