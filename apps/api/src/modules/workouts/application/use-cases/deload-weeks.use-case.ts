import { Injectable, Logger } from '@nestjs/common';
import { NotFoundError, ValidationError } from '../../../../common/errors';
import { BadgeCriteriaType, DeloadWeekChoice } from '../../../../common/enums';
import { addDays, localDate, mondayOf } from '../../../../common/time/local-date';
import { WorkoutsRepository } from '../../infrastructure/persistence/workouts.repository';
import { BadgesService } from '../../../badges/badges.service';
import { resolveCallerMember } from '../caller-member';
import { deloadAllowed, DELOAD_WINDOW_WEEKS } from '../../domain/deload-weeks';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

/** How far back the list goes: enough to show recent deloads and check the window for both weeks a member can mark. */
const LIST_WEEKS = 12;

interface DeloadContext {
  gymId: string;
  memberId: string;
  currentWeek: string;
  previousWeek: string;
}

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
    return this.view(await this.context(gymId, caller));
  }

  async mark(gymId: string, choice: DeloadWeekChoice, caller: AuthenticatedUser) {
    const ctx = await this.context(gymId, caller);
    const monday = choice === DeloadWeekChoice.CURRENT ? ctx.currentWeek : ctx.previousWeek;
    // Checked and written under a per-member lock, so two quick taps can't both pass the window check.
    const marked = await this.repo.addDeloadWeekIfAllowed(
      ctx.gymId,
      ctx.memberId,
      monday,
      { from: addDays(monday, -7 * (DELOAD_WINDOW_WEEKS - 1)), to: addDays(monday, 7 * (DELOAD_WINDOW_WEEKS - 1)) },
      (nearby) => deloadAllowed(monday, nearby),
    );
    if (!marked) {
      this.logger.warn(`Deload week refused, limit: gym=${ctx.gymId} member=${ctx.memberId} week=${monday}`);
      throw new ValidationError(`You can take one deload week every ${DELOAD_WINDOW_WEEKS} weeks`, 'DELOAD_LIMIT_REACHED');
    }
    this.logger.log(`Deload week marked: gym=${ctx.gymId} member=${ctx.memberId} week=${monday}`);
    // A deload can extend a paused overload streak; fire-and-forget, as after a workout.
    void this.badges.checkAuto(ctx.memberId, ctx.gymId, [BadgeCriteriaType.OVERLOAD_WEEKS]);
    return this.view(ctx);
  }

  async unmarkCurrent(gymId: string, caller: AuthenticatedUser) {
    const ctx = await this.context(gymId, caller);
    if (!(await this.repo.removeDeloadWeek(ctx.memberId, ctx.currentWeek))) {
      throw new NotFoundError('This week is not a deload week', 'DELOAD_WEEK_NOT_FOUND');
    }
    this.logger.log(`Deload week removed: gym=${ctx.gymId} member=${ctx.memberId} week=${ctx.currentWeek}`);
    return this.view(ctx);
  }

  private async view(ctx: DeloadContext) {
    const weeks = await this.repo.listDeloadWeeks(
      ctx.memberId,
      addDays(ctx.currentWeek, -7 * LIST_WEEKS),
      addDays(ctx.currentWeek, 7 * DELOAD_WINDOW_WEEKS),
    );
    return {
      currentWeek: ctx.currentWeek,
      previousWeek: ctx.previousWeek,
      weeks,
      canMarkCurrent: !weeks.includes(ctx.currentWeek) && deloadAllowed(ctx.currentWeek, weeks),
      canMarkPrevious: !weeks.includes(ctx.previousWeek) && deloadAllowed(ctx.previousWeek, weeks),
    };
  }

  private async context(gymId: string, caller: AuthenticatedUser): Promise<DeloadContext> {
    const member = await resolveCallerMember(this.repo, gymId, caller);
    const timeZone = await this.repo.findGymTimezone(gymId);
    if (!timeZone) throw new NotFoundError('Gym not found', 'GYM_NOT_FOUND');
    const currentWeek = mondayOf(localDate(new Date(), timeZone));
    return { gymId, memberId: member.id, currentWeek, previousWeek: addDays(currentWeek, -7) };
  }
}
