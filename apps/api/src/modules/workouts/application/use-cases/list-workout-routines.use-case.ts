import { Injectable } from '@nestjs/common';
import { WorkoutsRepository } from '../../infrastructure/persistence/workouts.repository';
import { LibraryExerciseLookup } from '../../../exercise-library/application/library-exercise-lookup';
import { resolveCallerMember } from '../caller-member';
import { toRoutineView } from '../workout-views';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

/** The caller's saved routines, most recently changed first. */
@Injectable()
export class ListWorkoutRoutinesUseCase {
  constructor(
    private readonly repo: WorkoutsRepository,
    private readonly library: LibraryExerciseLookup,
  ) {}

  async execute(gymId: string, caller: AuthenticatedUser) {
    const member = await resolveCallerMember(this.repo, gymId, caller);
    const routines = await this.repo.listRoutines(member.id);
    const library = await this.library.byIds(routines.flatMap((r) => r.exercises.map((e) => e.exerciseId)));
    return routines.map((routine) => toRoutineView(routine, library));
  }
}
