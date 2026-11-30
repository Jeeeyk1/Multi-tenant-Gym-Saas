import { Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../../common/errors';
import { WorkoutsRepository } from '../../infrastructure/persistence/workouts.repository';
import { resolveCallerMember } from '../caller-member';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

/** Deletes one of the caller's routines. Sessions started from it keep their sets; they just lose the link. */
@Injectable()
export class DeleteWorkoutRoutineUseCase {
  constructor(private readonly repo: WorkoutsRepository) {}

  async execute(gymId: string, routineId: string, caller: AuthenticatedUser): Promise<void> {
    const member = await resolveCallerMember(this.repo, gymId, caller);
    if (!(await this.repo.findRoutine(routineId, member.id))) {
      throw new NotFoundError('Workout not found', 'ROUTINE_NOT_FOUND');
    }
    await this.repo.deleteRoutine(routineId);
  }
}
