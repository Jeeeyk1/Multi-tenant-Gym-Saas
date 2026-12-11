import { Injectable } from '@nestjs/common';
import { ConflictError, ForbiddenError, NotFoundError } from '../../../../common/errors';
import { StaffInvitationStatus } from '../../../../common/enums';
import { hashToken } from '../../../../common/auth/token-hash';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { StaffInvitationsRepository } from '../../infrastructure/persistence/staff-invitations.repository';

/** An invitation the presented token may act on, with the account (if any) that has the invited email. */
export interface InvitationForInvitee {
  tokenHash: string;
  invitation: NonNullable<Awaited<ReturnType<StaffInvitationsRepository['findByTokenHash']>>>;
  account: Awaited<ReturnType<StaffInvitationsRepository['findAccountByEmail']>>;
}

/**
 * The checks shared by previewing and accepting an invitation from its emailed link. The token proves the
 * person reads the invited inbox. A signed-in session for any other account is refused, so nobody accepts
 * on someone else's behalf by mistake.
 */
@Injectable()
export class StaffInvitationAccessService {
  constructor(private readonly invitations: StaffInvitationsRepository) {}

  async load(token: string, session: AuthenticatedUser | undefined): Promise<InvitationForInvitee> {
    const tokenHash = hashToken(token);
    const invitation = await this.invitations.findByTokenHash(tokenHash);
    if (!invitation) throw invalid();

    if (invitation.status === StaffInvitationStatus.ACCEPTED) {
      throw new ConflictError('This invitation has already been accepted', 'STAFF_INVITE_USED');
    }
    if (invitation.status !== StaffInvitationStatus.PENDING) throw invalid();
    if (invitation.expiresAt <= new Date()) {
      throw new ConflictError('This invitation has expired. Ask the gym to send a new one.', 'STAFF_INVITE_EXPIRED');
    }

    const account = await this.invitations.findAccountByEmail(invitation.email);
    if (session && session.sub !== account?.id) {
      throw new ForbiddenError(
        'You are signed in with a different account. Sign out, then open the invitation link again.',
        'SIGNED_IN_AS_DIFFERENT_USER',
      );
    }
    if (account && (!account.isActive || account.deletedAt)) {
      throw new ForbiddenError('This account is disabled', 'ACCOUNT_INACTIVE');
    }
    return { tokenHash, invitation, account };
  }
}

const invalid = () => new NotFoundError('This invitation link is not valid', 'STAFF_INVITE_INVALID');
