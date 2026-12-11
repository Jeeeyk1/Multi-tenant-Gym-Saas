import { Injectable, Logger } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { ConflictError, ValidationError } from '../../../../common/errors';
import { LoginType } from '../../../../common/enums';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { StaffInvitationsRepository } from '../../infrastructure/persistence/staff-invitations.repository';
import { StaffInvitationAccessService } from '../services/staff-invitation-access.service';

const BCRYPT_ROUNDS = 12;

export interface AcceptStaffInvitationResult {
  gymName: string;
  /** Where the person signs in to the gym next. */
  signIn: { type: LoginType.GYM; code: string };
}

/**
 * Accepts a staff invitation from its emailed link: the person becomes staff at the gym with the invited
 * role. An existing account is linked as it is (its password is never changed); a new person, or an account
 * that never set a password, sets one here. Works once per link.
 */
@Injectable()
export class AcceptStaffInvitationUseCase {
  private readonly logger = new Logger(AcceptStaffInvitationUseCase.name);

  constructor(
    private readonly access: StaffInvitationAccessService,
    private readonly invitations: StaffInvitationsRepository,
  ) {}

  async execute(
    token: string,
    password: string | undefined,
    session: AuthenticatedUser | undefined,
  ): Promise<AcceptStaffInvitationResult> {
    const { tokenHash, invitation, account } = await this.access.load(token, session);

    const passwordRequired = !account?.hasPassword;
    if (passwordRequired && !password) {
      throw new ValidationError('Choose a password to finish joining', 'PASSWORD_REQUIRED');
    }
    const passwordHash = passwordRequired ? await bcrypt.hash(password as string, BCRYPT_ROUNDS) : undefined;

    const result = await this.invitations.accept({
      invitationId: invitation.id,
      tokenHash,
      gymId: invitation.gymId,
      email: invitation.email,
      fullName: invitation.fullName,
      phone: invitation.phone,
      role: invitation.role,
      existingUserId: account?.id ?? null,
      passwordHash,
    });

    switch (result.outcome) {
      case 'NOT_CLAIMED':
        throw new ConflictError('This invitation is no longer valid', 'STAFF_INVITE_USED');
      case 'STAFF_INACTIVE':
        throw new ConflictError(
          'Your access at this gym was turned off. Contact the gym to turn it back on.',
          'STAFF_INACTIVE',
        );
      case 'ACCOUNT_CHANGED':
        throw new ConflictError('Your account changed while accepting. Open the link and try again.', 'ACCOUNT_CHANGED');
      case 'ACCEPTED':
        this.logger.log(
          `staff invitation accepted gym=${invitation.gymId} invitation=${invitation.id} user=${result.userId} staff=${result.staffId} newAccount=${account === null}`,
        );
        return { gymName: invitation.gym.name, signIn: { type: LoginType.GYM, code: invitation.gym.code } };
    }
  }
}
