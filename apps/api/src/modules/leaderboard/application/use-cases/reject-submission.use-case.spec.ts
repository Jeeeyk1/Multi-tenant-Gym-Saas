import { RejectSubmissionUseCase } from './reject-submission.use-case';
import { Permission, PrSubmissionStatus } from '../../../../common/enums';
import type { LeaderboardRepository } from '../../infrastructure/persistence/leaderboard.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = {
  findSubmissionById: jest.fn(),
  rejectSubmission: jest.fn(),
} as unknown as jest.Mocked<LeaderboardRepository>;

const reviewer = (permissions: string[] = [Permission.LEADERBOARD_REVIEW]): AuthenticatedUser => ({
  sub: 'user-coach',
  type: 'gym',
  gymId: 'gym-1',
  roles: ['TRAINER'],
  permissions,
});

describe('RejectSubmissionUseCase', () => {
  const useCase = new RejectSubmissionUseCase(repo);

  beforeEach(() => jest.clearAllMocks());

  it('rejects a pending submission with the reviewer and reason', async () => {
    repo.findSubmissionById.mockResolvedValue({ id: 's-1', status: PrSubmissionStatus.PENDING } as never);
    repo.rejectSubmission.mockResolvedValue({ id: 's-1', status: PrSubmissionStatus.REJECTED } as never);

    await expect(useCase.execute('s-1', 'gym-1', reviewer(), 'Video cut off')).resolves.toMatchObject({
      status: PrSubmissionStatus.REJECTED,
    });
    expect(repo.findSubmissionById).toHaveBeenCalledWith('s-1', 'gym-1');
    expect(repo.rejectSubmission).toHaveBeenCalledWith('s-1', 'user-coach', 'Video cut off');
  });

  it("answers not found for a submission that isn't in this gym", async () => {
    repo.findSubmissionById.mockResolvedValue(null);

    await expect(useCase.execute('s-other', 'gym-1', reviewer(), 'x')).rejects.toMatchObject({
      code: 'SUBMISSION_NOT_FOUND',
    });
    expect(repo.rejectSubmission).not.toHaveBeenCalled();
  });

  it('refuses a submission that was already reviewed', async () => {
    repo.findSubmissionById.mockResolvedValue({ id: 's-1', status: PrSubmissionStatus.APPROVED } as never);

    await expect(useCase.execute('s-1', 'gym-1', reviewer(), 'x')).rejects.toMatchObject({
      code: 'SUBMISSION_NOT_PENDING',
    });
    expect(repo.rejectSubmission).not.toHaveBeenCalled();
  });

  it('refuses a caller without leaderboard.review, and another gym', async () => {
    await expect(useCase.execute('s-1', 'gym-1', reviewer([]), 'x')).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
    await expect(useCase.execute('s-1', 'gym-2', reviewer(), 'x')).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(repo.findSubmissionById).not.toHaveBeenCalled();
  });
});
