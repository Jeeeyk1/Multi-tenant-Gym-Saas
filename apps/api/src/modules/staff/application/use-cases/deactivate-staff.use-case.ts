import { Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../../common/errors';
import { StaffRepository } from '../../infrastructure/persistence/staff.repository';
import { assertCanManageStaff } from '../../domain/staff-management.rules';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission } from '../../../../common/auth/authorization';
import { Permission, SessionEndReason } from '../../../../common/enums';
import { SessionRevocationService } from '../../../identity/application/services/session-revocation.service';

@Injectable()
export class DeactivateStaffUseCase {
  constructor(
    private readonly repo: StaffRepository,
    private readonly sessions: SessionRevocationService,
  ) {}

  async execute(gymId: string, staffId: string, caller: AuthenticatedUser) {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.STAFF_MANAGE);

    const staff = await this.repo.findStaffById(staffId, gymId);
    if (!staff) {
      throw new NotFoundError('Staff member not found');
    }

    assertCanManageStaff(caller, staff);

    const result = await this.repo.deactivate(staffId);
    await this.sessions.endGymSessions(staff.userId, gymId, SessionEndReason.STAFF_DEACTIVATED);
    return result;
  }
}
