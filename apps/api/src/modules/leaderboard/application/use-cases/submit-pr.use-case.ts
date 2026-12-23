import { Inject, Injectable, Logger } from '@nestjs/common';
import { STORAGE_PORT, StoragePort } from '../../../../common/adapters/storage/storage.port';
import { ForbiddenError, NotFoundError } from '../../../../common/errors';
import { LeaderboardErrorCode, MembershipAccessErrorCode, MemberStatus, PrSubmissionStatus, PrSubmissionType, Permission } from '../../../../common/enums';
import { withoutMemberDetails } from '../../../../common/auth/member-details';
import { calculateEstimated1rm } from '../../domain/pr-calculator';
import { LeaderboardRepository } from '../../infrastructure/persistence/leaderboard.repository';
import { CacheService } from '../../../../common/cache/cache.service';
import { leaderboardCacheKey } from '../leaderboard-cache';
import { ownPrPhotoUrl } from '../pr-photo';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertAnyPermission, assertGymAccess, assertPermission } from '../../../../common/auth/authorization';

export interface SubmitPrInput {
  exerciseId: string;
  weightKg: number;
  reps: number;
  photoUrl: string;
  notes?: string;
  /** Provided only for staff-for-member submission. */
  targetMemberId?: string;
}

@Injectable()
export class SubmitPrUseCase {
  private readonly logger = new Logger(SubmitPrUseCase.name);

  constructor(
    private readonly repo: LeaderboardRepository,
    private readonly cache: CacheService,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
  ) {}

  async execute(gymId: string, input: SubmitPrInput, caller: AuthenticatedUser) {
    assertGymAccess(caller, gymId);

    const isStaffSubmission = !!input.targetMemberId;

    // Submitting for someone else (auto-approved) needs leaderboard.review. Submitting for yourself needs the
    // member permission (or the staff one); the member comes from the token and the PR waits for review.
    if (isStaffSubmission) {
      assertPermission(caller, Permission.LEADERBOARD_REVIEW);
    } else {
      assertAnyPermission(caller, Permission.LEADERBOARD_SUBMIT_SELF, Permission.LEADERBOARD_SUBMIT);
    }

    // Resolve the member being submitted for
    let memberId: string;
    if (isStaffSubmission) {
      // The id comes from the request body — it must be a member of this gym.
      const target = await this.repo.findMemberInGym(input.targetMemberId!, gymId);
      if (!target) throw new NotFoundError('Member not found', 'MEMBER_NOT_FOUND');
      // Auto-approved, so only for an active member, and never for yourself (that would skip review).
      if (target.status !== MemberStatus.ACTIVE) {
        throw new ForbiddenError('Only active members can have PRs recorded', LeaderboardErrorCode.MEMBER_NOT_ACTIVE);
      }
      if (target.userId === caller.sub) {
        throw new ForbiddenError('You can\'t record your own PR', LeaderboardErrorCode.SELF_REVIEW_NOT_ALLOWED);
      }
      memberId = target.id;
    } else {
      const member = await this.repo.findMemberByUserId(caller.sub, gymId);
      if (!member) throw new NotFoundError('Member not found', 'MEMBER_NOT_FOUND');
      if (member.status !== MemberStatus.ACTIVE) {
        throw new ForbiddenError('Only active members can submit PRs', MembershipAccessErrorCode.MEMBERSHIP_NOT_ACTIVE);
      }
      memberId = member.id;
    }

    // Verify exercise is available to this gym
    const exercise = await this.repo.findExerciseById(input.exerciseId);
    if (!exercise || !exercise.isActive) {
      throw new NotFoundError('Exercise not found', 'EXERCISE_NOT_FOUND');
    }
    if (exercise.gymId !== null && exercise.gymId !== gymId) {
      throw new NotFoundError('Exercise not found', 'EXERCISE_NOT_FOUND');
    }

    // Only a photo the submitter uploaded for this gym, so nobody can attach another member's photo or an outside link.
    const photoUrl = ownPrPhotoUrl(this.storage, this.logger, input.photoUrl, { gymId, userId: caller.sub });

    const estimated1rm = calculateEstimated1rm(input.weightKg, input.reps);
    const status = isStaffSubmission
      ? PrSubmissionStatus.APPROVED
      : PrSubmissionStatus.PENDING;
    const submissionType = isStaffSubmission
      ? PrSubmissionType.STAFF
      : PrSubmissionType.SELF;

    const submission = await this.repo.createSubmission({
      gymId,
      memberId,
      exerciseId: input.exerciseId,
      weightKg: input.weightKg,
      reps: input.reps,
      estimated1rm,
      photoUrl,
      status,
      submissionType,
      submittedByUserId: caller.sub,
      notes: input.notes,
    });

    // A staff submission is auto-approved and lands on the board immediately —
    // bust the cache. A self-submission is PENDING and doesn't affect the board.
    if (status === PrSubmissionStatus.APPROVED) {
      await this.cache.del(leaderboardCacheKey(gymId));
    }

    // Staff without members.details (trainers) don't get the member's membership number.
    if (!isStaffSubmission) return submission;
    const [visible] = withoutMemberDetails([submission], caller);
    return visible;
  }
}
