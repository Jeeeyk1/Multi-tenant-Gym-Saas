import { Injectable } from '@nestjs/common';
import { StaffRepository } from '../../infrastructure/persistence/staff.repository';
import {
  StaffInvitationsRepository,
  type StaffInvitationRow,
} from '../../infrastructure/persistence/staff-invitations.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertAnyPermission, assertGymAccess } from '../../../../common/auth/authorization';
import { Permission, StaffListEntryKind } from '../../../../common/enums';

type StaffRow = Awaited<ReturnType<StaffRepository['listStaff']>>[number];

/** An open invitation as the gym sees it: only what the inviter typed. */
export type InvitationEntry = StaffInvitationRow & { kind: StaffListEntryKind.INVITATION; expired: boolean };
export type StaffEntry = StaffRow & { kind: StaffListEntryKind.STAFF };

@Injectable()
export class ListStaffUseCase {
  constructor(
    private readonly repo: StaffRepository,
    private readonly invitations: StaffInvitationsRepository,
  ) {}

  /** The gym's staff records, then its open invitations (people who haven't accepted yet). */
  async execute(gymId: string, caller: AuthenticatedUser): Promise<(StaffEntry | InvitationEntry)[]> {
    assertGymAccess(caller, gymId);
    assertAnyPermission(caller, Permission.STAFF_VIEW, Permission.STAFF_MANAGE);

    const [staff, invitations] = await Promise.all([this.repo.listStaff(gymId), this.invitations.listOpen(gymId)]);
    const now = new Date();
    return [
      ...staff.map((s) => ({ ...s, kind: StaffListEntryKind.STAFF as const })),
      ...invitations.map((i) => ({ ...i, kind: StaffListEntryKind.INVITATION as const, expired: i.expiresAt <= now })),
    ];
  }

  listRoles() {
    return this.repo.listRoles();
  }
}
