import { ConflictError, ForbiddenError } from '../../../common/errors';
import { LeaderboardErrorCode, PrSubmissionStatus } from '../../../common/enums';
import type { AuthenticatedUser } from '../../../common/types/auth.types';

interface ReviewableSubmission {
  status: string;
  member: { user: { id: string } };
  submittedByUser: { id: string } | null;
}

/** A reviewer may decide a pending PR that is neither theirs nor one they submitted. */
export function assertCanReview(submission: ReviewableSubmission, caller: AuthenticatedUser): void {
  if (submission.status !== PrSubmissionStatus.PENDING) {
    throw new ConflictError('Submission is not pending', LeaderboardErrorCode.SUBMISSION_NOT_PENDING);
  }
  if (submission.member.user.id === caller.sub || submission.submittedByUser?.id === caller.sub) {
    throw new ForbiddenError('You can\'t review your own PR', LeaderboardErrorCode.SELF_REVIEW_NOT_ALLOWED);
  }
}

/** The conditional update found the submission no longer pending: another reviewer was first. */
export function notPendingAnymore(): ConflictError {
  return new ConflictError('Submission is not pending', LeaderboardErrorCode.SUBMISSION_NOT_PENDING);
}
