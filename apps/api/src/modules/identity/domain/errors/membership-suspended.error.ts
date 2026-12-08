import { ForbiddenError } from '../../../../common/errors';

/**
 * Correct password, but the person's only access to this gym is a suspended membership.
 * Only sent after the password checked out, so it reveals nothing to someone guessing.
 */
export class MembershipSuspendedError extends ForbiddenError {
  constructor() {
    super('This membership is suspended. Contact your gym.', 'MEMBERSHIP_SUSPENDED');
  }
}
