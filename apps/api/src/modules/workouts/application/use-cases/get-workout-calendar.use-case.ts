import { Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../../common/errors';
import { localDate } from '../../../../common/time/local-date';
import { WorkoutsRepository } from '../../infrastructure/persistence/workouts.repository';
import { resolveCallerMember } from '../caller-member';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

/** The caller's training days in a month (gym timezone): sessions, minutes, and exercises that beat last time. */
@Injectable()
export class GetWorkoutCalendarUseCase {
  constructor(private readonly repo: WorkoutsRepository) {}

  async execute(gymId: string, month: string, caller: AuthenticatedUser) {
    const member = await resolveCallerMember(this.repo, gymId, caller);
    const timeZone = await this.repo.findGymTimezone(gymId);
    if (!timeZone) throw new NotFoundError('Gym not found', 'GYM_NOT_FOUND');
    // `today` (gym timezone) lets the app highlight today and stop at the current month without guessing.
    return {
      month,
      today: localDate(new Date(), timeZone),
      days: await this.repo.summarizeSessionsByDay(member.id, month, timeZone),
    };
  }
}
