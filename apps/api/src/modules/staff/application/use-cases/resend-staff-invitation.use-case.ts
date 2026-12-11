import { Injectable, Logger } from '@nestjs/common';
import { NotFoundError } from '../../../../common/errors';
import { EmailService } from '../../../../common/email/email.service';
import { StaffRepository } from '../../infrastructure/persistence/staff.repository';
import { StaffInvitationsRepository } from '../../infrastructure/persistence/staff-invitations.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission } from '../../../../common/auth/authorization';
import { Permission } from '../../../../common/enums';
import { assertCanGrantRole } from '../../domain/staff-management.rules';

export interface ResendStaffInvitationResult {
  email: string;
  expiresAt: Date;
  /** False when the email provider refused the message. */
  emailSent: boolean;
}

/**
 * Emails an open invitation again with a new link and a new expiry (also for one that has run out). The
 * earlier link stops working. Only an owner can resend an owner invitation.
 */
@Injectable()
export class ResendStaffInvitationUseCase {
  private readonly logger = new Logger(ResendStaffInvitationUseCase.name);

  constructor(
    private readonly staff: StaffRepository,
    private readonly invitations: StaffInvitationsRepository,
    private readonly email: EmailService,
  ) {}

  async execute(gymId: string, invitationId: string, caller: AuthenticatedUser): Promise<ResendStaffInvitationResult> {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.STAFF_MANAGE);

    const invitation = await this.invitations.findOpenInGym(invitationId, gymId);
    if (!invitation) throw notFound();
    if (invitation.role) assertCanGrantRole(caller, invitation.role);

    const gym = await this.staff.findGymForInvite(gymId);
    if (!gym) throw new NotFoundError('Gym not found', 'GYM_NOT_FOUND');

    const reissued = await this.invitations.reissueToken(invitationId, gymId);
    if (!reissued) throw notFound();

    const emailSent = await this.email.sendStaffInvitation({
      to: invitation.email,
      fullName: invitation.fullName,
      gymName: gym.name,
      token: reissued.token,
    });
    if (emailSent) this.logger.log(`staff invitation resent gym=${gymId} invitation=${invitationId} by=${caller.sub}`);
    else this.logger.warn(`staff invitation resend email not sent gym=${gymId} invitation=${invitationId}`);

    return { email: invitation.email, expiresAt: reissued.expiresAt, emailSent };
  }
}

const notFound = () => new NotFoundError('Invitation not found', 'STAFF_INVITE_NOT_FOUND');
