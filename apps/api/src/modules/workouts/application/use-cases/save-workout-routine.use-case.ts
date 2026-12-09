import { Injectable } from '@nestjs/common';
import { NotFoundError, ValidationError } from '../../../../common/errors';
import { WorkoutsRepository } from '../../infrastructure/persistence/workouts.repository';
import { LibraryExerciseLookup } from '../../../exercise-library/application/library-exercise-lookup';
import { resolveCallerMember } from '../caller-member';
import { assertKnownExercises, toRoutineView } from '../workout-views';
import { DEFAULT_REST_SECONDS, MAX_ROUTINES_PER_MEMBER } from '../../domain/workout-limits';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

export interface SaveRoutineInput {
  name: string;
  exercises: { exerciseId: string; restSeconds?: number; targetSets?: number }[];
}

/** Creates a routine, or replaces one the caller owns (name and whole exercise list). */
@Injectable()
export class SaveWorkoutRoutineUseCase {
  constructor(
    private readonly repo: WorkoutsRepository,
    private readonly library: LibraryExerciseLookup,
  ) {}

  async create(gymId: string, input: SaveRoutineInput, caller: AuthenticatedUser) {
    const member = await resolveCallerMember(this.repo, gymId, caller);
    if ((await this.repo.countRoutines(member.id)) >= MAX_ROUTINES_PER_MEMBER) {
      throw new ValidationError(`You can save up to ${MAX_ROUTINES_PER_MEMBER} workouts`, 'ROUTINE_LIMIT_REACHED');
    }
    const { name, exercises, library } = await this.prepare(input);
    const routine = await this.repo.createRoutine({ gymId, memberId: member.id, name, exercises });
    return toRoutineView(routine, library);
  }

  async update(gymId: string, routineId: string, input: SaveRoutineInput, caller: AuthenticatedUser) {
    const member = await resolveCallerMember(this.repo, gymId, caller);
    if (!(await this.repo.findRoutine(routineId, member.id))) {
      throw new NotFoundError('Workout not found', 'ROUTINE_NOT_FOUND');
    }
    const { name, exercises, library } = await this.prepare(input);
    const routine = await this.repo.updateRoutine(routineId, { name, exercises });
    return toRoutineView(routine, library);
  }

  private async prepare(input: SaveRoutineInput) {
    const name = input.name.trim();
    if (!name) throw new ValidationError('Give the workout a name', 'ROUTINE_NAME_REQUIRED');

    const library = await this.library.byIds(input.exercises.map((e) => e.exerciseId));
    assertKnownExercises(input.exercises.map((e) => e.exerciseId), library);

    const exercises = input.exercises.map((e) => ({
      exerciseId: e.exerciseId,
      restSeconds: e.restSeconds ?? DEFAULT_REST_SECONDS,
      targetSets: e.targetSets ?? null,
    }));
    return { name, exercises, library };
  }
}
