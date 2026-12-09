import { Injectable } from '@nestjs/common';
import { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission, hasPermission } from '../../../../common/auth/authorization';
import { MemberStatus, Permission } from '../../../../common/enums';
import { visibleMember } from '../../domain/member-visibility';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

@Injectable()
export class ListMembersUseCase {
  constructor(private readonly repo: MembersRepository) {}

  async execute(
    gymId: string,
    query: { page?: number; limit?: number; search?: string; status?: MemberStatus },
    caller: AuthenticatedUser,
  ) {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.MEMBERS_VIEW);

    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(MAX_LIMIT, Math.max(1, query.limit ?? DEFAULT_LIMIT));
    const skip = (page - 1) * limit;

    // Trainers (no members.details) only see names, so they may only search by name: matching
    // on email or membership number would reveal details they can't otherwise see.
    const filters = {
      search: query.search,
      status: query.status,
      matchDetails: hasPermission(caller, Permission.MEMBERS_DETAILS),
    };
    const [data, total] = await Promise.all([
      this.repo.listMembers(gymId, skip, limit, filters),
      this.repo.countMembers(gymId, filters),
    ]);

    return {
      data: data.map((member) => visibleMember(member, caller)),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }
}
