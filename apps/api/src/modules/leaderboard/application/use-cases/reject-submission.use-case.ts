import { Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../../common/errors';
import { Permission } from '../../../../common/enums';
import { withoutMemberDetails } from '../../../../common/auth/member-details';
import { assertCanReview, notPendingAnymore } from '../review-rules';
import { LeaderboardRepository } from '../../infrastructure/persistence/leaderboard.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission } from '../../../../common/auth/authorization';

@Injectable()
export class RejectSubmissionUseCase {
  constructor(private readonly repo: LeaderboardRepository) {}

  async execute(
    submissionId: string,
    gymId: string,
    caller: AuthenticatedUser,
    reason: string,
  ) {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.LEADERBOARD_REVIEW);

    const submission = await this.repo.findSubmissionById(submissionId, gymId);
    if (!submission) {
      throw new NotFoundError('Submission not found', 'SUBMISSION_NOT_FOUND');
    }
    assertCanReview(submission, caller);

    const rejected = await this.repo.rejectSubmission(submissionId, gymId, caller.sub, reason);
    if (!rejected) throw notPendingAnymore();
    const [visible] = withoutMemberDetails([rejected], caller);
    return visible;
  }
}
