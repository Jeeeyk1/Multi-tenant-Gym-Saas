import { RejectSubmissionUseCase } from './reject-submission.use-case';
import { Permission, PrSubmissionStatus } from '../../../../common/enums';
import type { LeaderboardRepository } from '../../infrastructure/persistence/leaderboard.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = {
  findSubmissionById: jest.fn(),
  rejectSubmission: jest.fn(),
} as unknown as jest.Mocked<LeaderboardRepository>;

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

describe('RejectSubmissionUseCase', () => {
  const useCase = new RejectSubmissionUseCase(repo);

  beforeEach(() => jest.clearAllMocks());

  it('rejects a pending submission with the reviewer and reason', async () => {
    repo.findSubmissionById.mockResolvedValue(pending() as never);
    repo.rejectSubmission.mockResolvedValue({ ...pending(), status: PrSubmissionStatus.REJECTED } as never);

    await expect(useCase.execute('s-1', 'gym-1', reviewer(), 'Video cut off')).resolves.toMatchObject({
      status: PrSubmissionStatus.REJECTED,
    });
    expect(repo.findSubmissionById).toHaveBeenCalledWith('s-1', 'gym-1');
    expect(repo.rejectSubmission).toHaveBeenCalledWith('s-1', 'gym-1', 'user-coach', 'Video cut off');
  });

  it("answers not found for a submission that isn't in this gym", async () => {
    repo.findSubmissionById.mockResolvedValue(null);

    await expect(useCase.execute('s-other', 'gym-1', reviewer(), 'x')).rejects.toMatchObject({
      code: 'SUBMISSION_NOT_FOUND',
    });
    expect(repo.rejectSubmission).not.toHaveBeenCalled();
  });

  it('refuses a submission that was already reviewed', async () => {
    repo.findSubmissionById.mockResolvedValue(pending({ status: PrSubmissionStatus.APPROVED }) as never);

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

  it('answers 409 when another reviewer decided it a moment earlier', async () => {
    repo.findSubmissionById.mockResolvedValue(pending() as never);
    repo.rejectSubmission.mockResolvedValue(null);
    await expect(useCase.execute('s-1', 'gym-1', reviewer(), 'x')).rejects.toMatchObject({ code: 'SUBMISSION_NOT_PENDING', statusCode: 409 });
  });

  it('refuses to let reviewers decide their own PR or one they submitted', async () => {
    repo.findSubmissionById.mockResolvedValue(pending({ member: { id: 'm', user: { id: 'user-coach' } } }) as never);
    await expect(useCase.execute('s-1', 'gym-1', reviewer(), 'x')).rejects.toMatchObject({ code: 'SELF_REVIEW_NOT_ALLOWED', statusCode: 403 });
    repo.findSubmissionById.mockResolvedValue(pending({ submittedByUser: { id: 'user-coach' } }) as never);
    await expect(useCase.execute('s-1', 'gym-1', reviewer(), 'x')).rejects.toMatchObject({ code: 'SELF_REVIEW_NOT_ALLOWED' });
    expect(repo.rejectSubmission).not.toHaveBeenCalled();
  });

  it('leaves out the membership number for a reviewer without members.details', async () => {
    repo.findSubmissionById.mockResolvedValue(pending() as never);
    repo.rejectSubmission.mockResolvedValue({ ...pending(), weightKg: '100', exercise: { id: 'ex-1' } } as never);
    const result = (await useCase.execute('s-1', 'gym-1', reviewer(), 'x')) as { member: Record<string, unknown> };
    expect(result.member).not.toHaveProperty('membershipNumber');
  });
});
