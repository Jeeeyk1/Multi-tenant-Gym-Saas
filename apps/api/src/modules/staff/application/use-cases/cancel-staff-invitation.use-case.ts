import { Injectable, Logger } from '@nestjs/common';
import { NotFoundError } from '../../../../common/errors';
import { StaffInvitationsRepository } from '../../infrastructure/persistence/staff-invitations.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission } from '../../../../common/auth/authorization';
import { Permission } from '../../../../common/enums';
import { assertCanGrantRole } from '../../domain/staff-management.rules';

/** Withdraws an open invitation; its link stops working. Only an owner can cancel an owner invitation. */
@Injectable()
export class CancelStaffInvitationUseCase {
  private readonly logger = new Logger(CancelStaffInvitationUseCase.name);

  constructor(private readonly invitations: StaffInvitationsRepository) {}

  async execute(gymId: string, invitationId: string, caller: AuthenticatedUser): Promise<void> {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.STAFF_MANAGE);

    const invitation = await this.invitations.findOpenInGym(invitationId, gymId);
    if (!invitation) throw notFound();
    if (invitation.role) assertCanGrantRole(caller, invitation.role);

    if (!(await this.invitations.cancel(invitationId, gymId))) throw notFound();
    this.logger.log(`staff invitation cancelled gym=${gymId} invitation=${invitationId} by=${caller.sub}`);
  }
}

const notFound = () => new NotFoundError('Invitation not found', 'STAFF_INVITE_NOT_FOUND');
