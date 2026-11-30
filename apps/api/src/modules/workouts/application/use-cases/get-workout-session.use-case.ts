import { Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../../common/errors';
import { WorkoutsRepository } from '../../infrastructure/persistence/workouts.repository';
import { LibraryExerciseLookup } from '../../../exercise-library/application/library-exercise-lookup';
import { resolveCallerMember } from '../caller-member';
import { toProgressView, toSetView } from '../workout-views';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

/** One of the caller's sessions with its exercises and sets, in the order they were done. */
@Injectable()
export class GetWorkoutSessionUseCase {
  constructor(
    private readonly repo: WorkoutsRepository,
    private readonly library: LibraryExerciseLookup,
  ) {}

  async execute(gymId: string, sessionId: string, caller: AuthenticatedUser) {
    const member = await resolveCallerMember(this.repo, gymId, caller);
    const session = await this.repo.findSession(sessionId, member.id);
    if (!session) throw new NotFoundError('Workout session not found', 'SESSION_NOT_FOUND');

    const { sets, routine, results, ...rest } = session;
    // One result per exercise, shown on the first position it appears at (an exercise done twice is one result).
    const progress = new Map(results.map((r) => [`${r.exerciseId}@${r.exercisePosition}`, toProgressView(r)]));
    const library = await this.library.byIds(sets.map((s) => s.exerciseId));
    const positions = [...new Set(sets.map((s) => s.exercisePosition))];
    return {
      ...rest,
      // Null when the session wasn't started from a routine, or the routine has since been deleted.
      routineName: routine?.name ?? null,
      exercises: positions.map((position) => {
        const exerciseSets = sets.filter((s) => s.exercisePosition === position);
        const exerciseId = exerciseSets[0].exerciseId;
        return {
          exercise: library.get(exerciseId) ?? null,
          sets: exerciseSets.map(toSetView),
          // Null for sessions saved before progress tracking.
          progress: progress.get(`${exerciseId}@${position}`) ?? null,
        };
      }),
    };
  }
}
