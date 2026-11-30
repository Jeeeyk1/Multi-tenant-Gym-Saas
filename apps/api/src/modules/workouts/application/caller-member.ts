import { ForbiddenError, NotFoundError } from '../../../common/errors';
import { assertGymAccess } from '../../../common/auth/authorization';
import type { AuthenticatedUser } from '../../../common/types/auth.types';
import type { WorkoutsRepository } from '../infrastructure/persistence/workouts.repository';

/** The caller's member record in this gym. Workout data is always the caller's own. */
export async function resolveCallerMember(repo: WorkoutsRepository, gymId: string, caller: AuthenticatedUser) {
  if (caller.type !== 'gym') {
    throw new ForbiddenError('Only gym members have workouts', 'FORBIDDEN');
  }
  assertGymAccess(caller, gymId);

  const member = await repo.findMemberByUserId(gymId, caller.sub);
  if (!member) {
    throw new NotFoundError('Member not found in this gym', 'MEMBER_NOT_FOUND');
  }
  return member;
}
