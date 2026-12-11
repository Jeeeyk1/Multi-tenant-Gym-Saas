import { ApproveSubmissionUseCase } from './approve-submission.use-case';
import { Permission, PrSubmissionStatus } from '../../../../common/enums';
import { leaderboardCacheKey } from '../leaderboard-cache';
import type { LeaderboardRepository } from '../../infrastructure/persistence/leaderboard.repository';
import type { BadgesService } from '../../../badges/badges.service';
import type { CacheService } from '../../../../common/cache/cache.service';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = {
  findSubmissionById: jest.fn(),
  approveSubmission: jest.fn(),
} as unknown as jest.Mocked<LeaderboardRepository>;
const badges = { checkMilestone: jest.fn() } as unknown as jest.Mocked<BadgesService>;
const cache = { del: jest.fn() } as unknown as jest.Mocked<CacheService>;

const pending = (over: Record<string, unknown> = {}) => ({
  id: 's-1',
  status: PrSubmissionStatus.PENDING,
  member: { id: 'member-1', membershipNumber: 'M-1', user: { id: 'user-member' } },
  submittedByUser: { id: 'user-member' },
  ...over,
});

const reviewer = (permissions: string[] = [Permission.LEADERBOARD_REVIEW]): AuthenticatedUser => ({
  sub: 'user-coach',
  type: 'gym',
  gymId: 'gym-1',
  roles: ['TRAINER'],
  permissions,
});

describe('ApproveSubmissionUseCase', () => {
  const useCase = new ApproveSubmissionUseCase(repo, badges, cache);

  beforeEach(() => {
    jest.clearAllMocks();
    badges.checkMilestone.mockResolvedValue(undefined);
    cache.del.mockResolvedValue(undefined as never);
  });

  it('approves a pending submission, clears the cached board and checks milestone badges', async () => {
    repo.findSubmissionById.mockResolvedValue(pending() as never);
    repo.approveSubmission.mockResolvedValue({
      id: 's-1',
      status: PrSubmissionStatus.APPROVED,
      weightKg: '142.5',
      member: { id: 'member-1' },
      exercise: { id: 'ex-1' },
    } as never);

    const result = await useCase.execute('s-1', 'gym-1', reviewer());

    expect(result).toMatchObject({ id: 's-1', status: PrSubmissionStatus.APPROVED });
    expect(repo.findSubmissionById).toHaveBeenCalledWith('s-1', 'gym-1');
    expect(repo.approveSubmission).toHaveBeenCalledWith('s-1', 'gym-1', 'user-coach');
    expect(cache.del).toHaveBeenCalledWith(leaderboardCacheKey('gym-1'));
    // Prisma returns decimals as strings; the badge check gets a number.
    expect(badges.checkMilestone).toHaveBeenCalledWith('member-1', 'gym-1', 'ex-1', 142.5);
  });

  it("answers not found for a submission that isn't in this gym", async () => {
    repo.findSubmissionById.mockResolvedValue(null);

    await expect(useCase.execute('s-other', 'gym-1', reviewer())).rejects.toMatchObject({
      code: 'SUBMISSION_NOT_FOUND',
      statusCode: 404,
    });
    expect(repo.approveSubmission).not.toHaveBeenCalled();
    expect(cache.del).not.toHaveBeenCalled();
  });

  it.each([PrSubmissionStatus.APPROVED, PrSubmissionStatus.REJECTED])('refuses a submission that is %s', async (status) => {
    repo.findSubmissionById.mockResolvedValue({ id: 's-1', status } as never);

    await expect(useCase.execute('s-1', 'gym-1', reviewer())).rejects.toMatchObject({ code: 'SUBMISSION_NOT_PENDING' });
    expect(repo.approveSubmission).not.toHaveBeenCalled();
    expect(badges.checkMilestone).not.toHaveBeenCalled();
  });

  it('refuses a caller without leaderboard.review', async () => {
    await expect(useCase.execute('s-1', 'gym-1', reviewer([Permission.LEADERBOARD_SUBMIT]))).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    expect(repo.findSubmissionById).not.toHaveBeenCalled();
  });

  it('refuses a token for another gym', async () => {
    await expect(useCase.execute('s-1', 'gym-2', reviewer())).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(repo.findSubmissionById).not.toHaveBeenCalled();
  });

  it('answers 409 when another reviewer decided it a moment earlier', async () => {
    repo.findSubmissionById.mockResolvedValue(pending() as never);
    repo.approveSubmission.mockResolvedValue(null);
    await expect(useCase.execute('s-1', 'gym-1', reviewer())).rejects.toMatchObject({ code: 'SUBMISSION_NOT_PENDING', statusCode: 409 });
  });

  it('refuses to let reviewers decide their own PR or one they submitted', async () => {
    repo.findSubmissionById.mockResolvedValue(pending({ member: { id: 'm', user: { id: 'user-coach' } } }) as never);
    await expect(useCase.execute('s-1', 'gym-1', reviewer())).rejects.toMatchObject({ code: 'SELF_REVIEW_NOT_ALLOWED', statusCode: 403 });
    repo.findSubmissionById.mockResolvedValue(pending({ submittedByUser: { id: 'user-coach' } }) as never);
    await expect(useCase.execute('s-1', 'gym-1', reviewer())).rejects.toMatchObject({ code: 'SELF_REVIEW_NOT_ALLOWED' });
    expect(repo.approveSubmission).not.toHaveBeenCalled();
  });

  it('leaves out the membership number for a reviewer without members.details', async () => {
    repo.findSubmissionById.mockResolvedValue(pending() as never);
    repo.approveSubmission.mockResolvedValue({ ...pending(), weightKg: '100', exercise: { id: 'ex-1' } } as never);
    const result = (await useCase.execute('s-1', 'gym-1', reviewer())) as { member: Record<string, unknown> };
    expect(result.member).not.toHaveProperty('membershipNumber');
  });
});
