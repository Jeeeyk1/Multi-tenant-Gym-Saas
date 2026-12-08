import { Injectable, Logger } from '@nestjs/common';
import { ConflictError, NotFoundError } from '../../../../common/errors';
import { EmailService } from '../../../../common/email/email.service';
import { StaffRepository } from '../../infrastructure/persistence/staff.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission } from '../../../../common/auth/authorization';
import { Permission, type StaffRole } from '../../../../common/enums';
import { assertCanGrantRole } from '../../domain/staff-management.rules';

export interface InviteStaffInput {
  email: string;
  fullName: string;
  phone?: string;
  role?: StaffRole;
}

export interface InviteStaffResult {
  staffId: string;
  userId: string;
  /** True when the person must activate their account from the emailed link before signing in. */
  activationRequired: boolean;
  /** False when the email provider refused the message; the staff record is created either way. */
  emailSent: boolean;
}

@Injectable()
export class InviteStaffUseCase {
  private readonly logger = new Logger(InviteStaffUseCase.name);

  constructor(
    private readonly repo: StaffRepository,
    private readonly email: EmailService,
  ) {}

  async execute(gymId: string, input: InviteStaffInput, caller: AuthenticatedUser): Promise<InviteStaffResult> {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.STAFF_MANAGE);
    if (input.role) assertCanGrantRole(caller, input.role);

    const gym = await this.repo.findGymForInvite(gymId);
    if (!gym) throw new NotFoundError('Gym not found', 'GYM_NOT_FOUND');

    // Check if a user with this email already exists
    const existingUser = await this.repo.findUserByEmail(input.email);

    if (existingUser) {
      // User exists — check if they're already a staff member at this gym
      const existingStaff = await this.repo.findStaffByUserId(existingUser.id, gymId);
      if (existingStaff) {
        throw new ConflictError(
          'This user is already a staff member at this gym',
          'STAFF_ALREADY_EXISTS',
        );
      }
    }

    const result = await this.repo.inviteStaff({
      gymId,
      email: input.email,
      fullName: input.fullName,
      phone: input.phone,
      existingUserId: existingUser?.id,
      roleName: input.role,
      invitedBy: caller.sub,
      // Someone who can already sign in just gets a notice. An activation link would set a
      // new password on an account they already use.
      issueInviteToken: !existingUser?.hasPassword,
    });
    this.logger.log(
      `staff invited gym=${gymId} staff=${result.staffId} user=${result.userId} role=${input.role ?? 'none'} by=${caller.sub}`,
    );

    const to = existingUser?.email ?? input.email;
    const fullName = existingUser?.fullName ?? input.fullName;
    const emailSent = result.inviteToken
      ? await this.email.sendStaffInvite({ to, fullName, gymName: gym.name, gymCode: gym.code, token: result.inviteToken })
      : await this.email.sendStaffAdded({ to, fullName, gymName: gym.name, gymCode: gym.code });
    if (!emailSent) this.logger.warn(`staff invite email not sent gym=${gymId} staff=${result.staffId}`);

    return {
      staffId: result.staffId,
      userId: result.userId,
      activationRequired: result.inviteToken !== null,
      emailSent,
    };
  }
}
