import { Injectable, Logger } from '@nestjs/common';
import { NotFoundError, ValidationError } from '../../../../common/errors';
import { DeloadWeekChoice } from '../../../../common/enums';
import { localDate } from '../../../../common/time/local-date';
import { WorkoutsRepository } from '../../infrastructure/persistence/workouts.repository';
import { BadgesService } from '../../../badges/badges.service';
import { resolveCallerMember } from '../caller-member';
import { addDays, deloadAllowed, DELOAD_WINDOW_WEEKS, mondayOf } from '../../domain/deload-weeks';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

/** How far back the list goes: enough to show recent deloads and check the window for both weeks a member can mark. */
const LIST_WEEKS = 12;

/**
 * The member's deload weeks. They can mark this week or last week (in case they forgot), at most one in any
 * 4 weeks, and unmark only this week (last week's streak result is settled).
 */
@Injectable()
export class DeloadWeeksUseCase {
  private readonly logger = new Logger(DeloadWeeksUseCase.name);

  constructor(
    private readonly repo: WorkoutsRepository,
    private readonly badges: BadgesService,
  ) {}

  async list(gymId: string, caller: AuthenticatedUser) {
    const { member, currentWeek, previousWeek } = await this.context(gymId, caller);
    const weeks = await this.repo.listDeloadWeeks(member.id, addDays(currentWeek, -7 * LIST_WEEKS), addDays(currentWeek, 7 * DELOAD_WINDOW_WEEKS));
    return {
      currentWeek,
      previousWeek,
      weeks,
      canMarkCurrent: !weeks.includes(currentWeek) && deloadAllowed(currentWeek, weeks),
      canMarkPrevious: !weeks.includes(previousWeek) && deloadAllowed(previousWeek, weeks),
    };
  }

  async mark(gymId: string, choice: DeloadWeekChoice, caller: AuthenticatedUser) {
    const { member, currentWeek, previousWeek } = await this.context(gymId, caller);
    const monday = choice === DeloadWeekChoice.CURRENT ? currentWeek : previousWeek;
    const nearby = await this.repo.listDeloadWeeks(
      member.id,
      addDays(monday, -7 * (DELOAD_WINDOW_WEEKS - 1)),
      addDays(monday, 7 * (DELOAD_WINDOW_WEEKS - 1)),
    );
    if (!deloadAllowed(monday, nearby)) {
      throw new ValidationError(`You can take one deload week every ${DELOAD_WINDOW_WEEKS} weeks`, 'DELOAD_LIMIT_REACHED');
    }
    await this.repo.addDeloadWeek(gymId, member.id, monday);
    this.logger.log(`Deload week marked: gym=${gymId} member=${member.id} week=${monday}`);
    // A deload can extend a paused streak; fire-and-forget, as after a workout.
    void this.badges.checkAuto(member.id, gymId);
    return this.list(gymId, caller);
  }

  async unmarkCurrent(gymId: string, caller: AuthenticatedUser) {
    const { member, currentWeek } = await this.context(gymId, caller);
    if (!(await this.repo.removeDeloadWeek(member.id, currentWeek))) {
      throw new NotFoundError('This week is not a deload week', 'DELOAD_WEEK_NOT_FOUND');
    }
    this.logger.log(`Deload week removed: gym=${gymId} member=${member.id} week=${currentWeek}`);
    return this.list(gymId, caller);
  }

  private async context(gymId: string, caller: AuthenticatedUser) {
    const member = await resolveCallerMember(this.repo, gymId, caller);
    const timeZone = await this.repo.findGymTimezone(gymId);
    if (!timeZone) throw new NotFoundError('Gym not found', 'GYM_NOT_FOUND');
    const currentWeek = mondayOf(localDate(new Date(), timeZone));
    return { member, currentWeek, previousWeek: addDays(currentWeek, -7) };
  }
}
