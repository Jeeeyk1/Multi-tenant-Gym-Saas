import { Injectable, Logger } from '@nestjs/common';
import { ConflictError, NotFoundError } from '../../../../common/errors';
import { EmailService } from '../../../../common/email/email.service';
import { StaffRepository } from '../../infrastructure/persistence/staff.repository';
import { assertCanManageStaff } from '../../domain/staff-management.rules';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission } from '../../../../common/auth/authorization';
import { Permission } from '../../../../common/enums';

export interface ResendStaffInviteResult {
  email: string;
  /** False when the email provider refused the message. */
  emailSent: boolean;
}

/**
 * Emails a staff member a fresh activation link. Only for staff who haven't set a password yet;
 * earlier links stop working.
 */
@Injectable()
export class ResendStaffInviteUseCase {
  private readonly logger = new Logger(ResendStaffInviteUseCase.name);

  constructor(
    private readonly repo: StaffRepository,
    private readonly email: EmailService,
  ) {}

  async execute(gymId: string, staffId: string, caller: AuthenticatedUser): Promise<ResendStaffInviteResult> {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.STAFF_MANAGE);

    const staff = await this.repo.findStaffById(staffId, gymId);
    if (!staff) throw new NotFoundError('Staff member not found');
    assertCanManageStaff(caller, staff);

    if (!staff.isActive) throw new ConflictError('This staff member is deactivated', 'STAFF_INACTIVE');
    if (await this.repo.userHasPassword(staff.userId)) {
      throw new ConflictError('This staff member has already activated their account', 'ALREADY_ACTIVATED');
    }

    const gym = await this.repo.findGymForInvite(gymId);
    if (!gym) throw new NotFoundError('Gym not found', 'GYM_NOT_FOUND');

    const token = await this.repo.reissueInviteToken(staff.userId);
    const emailSent = await this.email.sendStaffInvite({
      to: staff.user.email,
      fullName: staff.user.fullName,
      gymName: gym.name,
      gymCode: gym.code,
      token,
    });
    if (emailSent) this.logger.log(`staff invite resent gym=${gymId} staff=${staffId}`);
    else this.logger.warn(`staff invite resend email not sent gym=${gymId} staff=${staffId}`);

    return { email: staff.user.email, emailSent };
  }
}
