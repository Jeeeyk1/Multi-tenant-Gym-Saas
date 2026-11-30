import { Injectable } from '@nestjs/common';
import { WorkoutsRepository } from '../../infrastructure/persistence/workouts.repository';
import { resolveCallerMember } from '../caller-member';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

/** The caller's training days in a month (gym timezone): sessions, minutes, and exercises that beat last time. */
@Injectable()
export class GetWorkoutCalendarUseCase {
  constructor(private readonly repo: WorkoutsRepository) {}

  async execute(gymId: string, month: string, caller: AuthenticatedUser) {
    const member = await resolveCallerMember(this.repo, gymId, caller);
    const timeZone = member.gym.timezone;
    const range = await this.repo.monthBounds(month, timeZone);
    return { month, days: await this.repo.summarizeSessionsByDay(member.id, range, timeZone) };
  }
}
