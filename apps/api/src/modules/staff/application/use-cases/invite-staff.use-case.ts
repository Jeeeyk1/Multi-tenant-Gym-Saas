import { Injectable, Logger } from '@nestjs/common';
import { ConflictError, NotFoundError } from '../../../../common/errors';
import { EmailService } from '../../../../common/email/email.service';
import { StaffRepository } from '../../infrastructure/persistence/staff.repository';
import { StaffInvitationsRepository } from '../../infrastructure/persistence/staff-invitations.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission } from '../../../../common/auth/authorization';
import { Permission, StaffInvitationStatus, type StaffRole } from '../../../../common/enums';
import { assertCanGrantRole } from '../../domain/staff-management.rules';

export interface InviteStaffInput {
  email: string;
  fullName: string;
  phone?: string;
  role?: StaffRole;
}

/**
 * The same shape and values whether or not the email already has a FitOps account, so an invite can't be
 * used to find out who has one.
 */
export interface InviteStaffResult {
  invitationId: string;
  status: StaffInvitationStatus.PENDING;
  expiresAt: Date;
  /** False when the email provider refused the message; the invitation exists either way and can be resent. */
  emailSent: boolean;
}

/**
 * Invites someone to the gym's team. Nobody becomes staff here: the gym gets a pending invitation and the
 * person an emailed link. They become staff, with `role`, only when they accept
 * (AcceptStaffInvitationUseCase). Until then the gym sees only what the inviter typed.
 */
@Injectable()
export class InviteStaffUseCase {
  private readonly logger = new Logger(InviteStaffUseCase.name);

  constructor(
    private readonly staff: StaffRepository,
    private readonly invitations: StaffInvitationsRepository,
    private readonly email: EmailService,
  ) {}

  async execute(gymId: string, input: InviteStaffInput, caller: AuthenticatedUser): Promise<InviteStaffResult> {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.STAFF_MANAGE);
    if (input.role) assertCanGrantRole(caller, input.role);

    const email = input.email.trim().toLowerCase();
    const fullName = input.fullName.trim();

    const gym = await this.staff.findGymForInvite(gymId);
    if (!gym) throw new NotFoundError('Gym not found', 'GYM_NOT_FOUND');

    // Only about this gym's own team, which the gym already sees in its staff list.
    if (await this.invitations.findStaffAtGymByEmail(gymId, email)) {
      throw new ConflictError('This person is already on your team', 'STAFF_ALREADY_EXISTS');
    }
    const open = await this.invitations.findOpenInvitation(gymId, email);
    if (open && open.expiresAt > new Date()) throw pendingConflict();

    const invitation = await this.invitations.create({
      gymId,
      email,
      fullName,
      phone: input.phone?.trim() || undefined,
      role: input.role,
      invitedBy: caller.sub,
    });
    if (!invitation) throw pendingConflict();
    this.logger.log(
      `staff invitation created gym=${gymId} invitation=${invitation.id} role=${input.role ?? 'none'} by=${caller.sub}`,
    );

    const emailSent = await this.email.sendStaffInvitation({ to: email, fullName, gymName: gym.name, token: invitation.token });
    if (!emailSent) this.logger.warn(`staff invitation email not sent gym=${gymId} invitation=${invitation.id}`);

    return {
      invitationId: invitation.id,
      status: StaffInvitationStatus.PENDING,
      expiresAt: invitation.expiresAt,
      emailSent,
    };
  }
}

const pendingConflict = () =>
  new ConflictError('This person already has a pending invite. Resend it from the staff list.', 'STAFF_INVITE_PENDING');
