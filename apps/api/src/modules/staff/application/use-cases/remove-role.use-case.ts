import { Injectable, Logger } from '@nestjs/common';
import { NotFoundError } from '../../../../common/errors';
import { StaffRepository } from '../../infrastructure/persistence/staff.repository';
import { assertCanManageStaff } from '../../domain/staff-management.rules';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission } from '../../../../common/auth/authorization';
import { Permission, SessionEndReason } from '../../../../common/enums';
import { SessionRevocationService } from '../../../identity/application/services/session-revocation.service';

@Injectable()
export class RemoveRoleUseCase {
  private readonly logger = new Logger(RemoveRoleUseCase.name);

  constructor(
    private readonly repo: StaffRepository,
    private readonly sessions: SessionRevocationService,
  ) {}

  async execute(gymId: string, staffId: string, roleId: string, caller: AuthenticatedUser) {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.STAFF_MANAGE);

    const staff = await this.repo.findStaffById(staffId, gymId);
    if (!staff) {
      throw new NotFoundError('Staff member not found');
    }

    const roleName = staff.roles.find((r) => r.roleId === roleId)?.role.name;
    assertCanManageStaff(caller, staff, roleName);

    const assignment = await this.repo.findStaffRoleAssignment(staffId, roleId);
    if (!assignment) {
      throw new NotFoundError('Role assignment not found');
    }

    await this.repo.removeRole(staffId, roleId);
    this.logger.log(`staff role removed gym=${gymId} staff=${staffId} role=${roleName ?? roleId} by=${caller.sub}`);

    // With no role left their staff access is gone; end the sessions that still carry the old permissions.
    const rolesLeft = staff.roles.filter((r) => r.roleId !== roleId).length;
    if (rolesLeft === 0) {
      await this.sessions.endGymSessions(staff.userId, gymId, SessionEndReason.STAFF_NO_ROLES);
    } else {
      // Still staff, with fewer permissions: open chat sockets carry the old ones, so close them.
      this.sessions.disconnectChat(gymId, staff.userId, SessionEndReason.ROLE_CHANGED);
    }
  }
}
