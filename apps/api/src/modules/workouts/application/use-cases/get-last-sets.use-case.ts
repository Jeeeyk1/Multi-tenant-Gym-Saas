import { Injectable } from '@nestjs/common';
import { WorkoutsRepository } from '../../infrastructure/persistence/workouts.repository';
import { resolveCallerMember } from '../caller-member';
import { toSetView } from '../workout-views';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

/**
 * What the caller did last time for each exercise, to pre-fill reps and weight and to compare for progressive
 * overload. Exercises never done are left out.
 */
@Injectable()
export class GetLastSetsUseCase {
  constructor(private readonly repo: WorkoutsRepository) {}

  async execute(gymId: string, exerciseIds: string[], caller: AuthenticatedUser) {
    const member = await resolveCallerMember(this.repo, gymId, caller);
    const last = await this.repo.findLastSets(member.id, [...new Set(exerciseIds)]);
    return last.map((entry) => ({
      exerciseId: entry.exerciseId,
      performedAt: entry.performedAt,
      sets: entry.sets.map(toSetView),
    }));
  }
}
