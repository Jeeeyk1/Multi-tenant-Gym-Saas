import { Injectable } from '@nestjs/common';
import { WorkoutsRepository } from '../../infrastructure/persistence/workouts.repository';
import { resolveCallerMember } from '../caller-member';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

@Injectable()
export class ListWorkoutSessionsUseCase {
  constructor(private readonly repo: WorkoutsRepository) {}

  async execute(gymId: string, page: number, limit: number, caller: AuthenticatedUser) {
    const member = await resolveCallerMember(this.repo, gymId, caller);

    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      this.repo.listSessions(member.id, skip, limit),
      this.repo.countSessions(member.id),
    ]);

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }
}
