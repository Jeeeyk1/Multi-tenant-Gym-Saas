import { Injectable } from '@nestjs/common';
import type { BadgeCriteriaType } from '../../common/enums';
import { CheckAutoBadgesUseCase } from './application/use-cases/check-auto-badges.use-case';
import { CheckMilestoneBadgeUseCase } from './application/use-cases/check-milestone-badge.use-case';
import { BadgesRepository } from './infrastructure/persistence/badges.repository';
import { LadderService } from './application/ladder.service';
import { loadOverloadWeeks } from './application/badge-stats-loader';

/**
 * Thin facade exported for cross-module injection.
 * WorkoutsModule, CheckInsModule and AiModule (meals) call checkAuto.
 * LeaderboardModule calls checkMilestone after approving a PR.
 * LeaderboardModule calls ensureCycleExists and ensureDefaultLadders when activating exercises.
 * WorkoutsModule calls overloadWeekStreak for the workout calendar.
 */
@Injectable()
export class BadgesService {
  constructor(
    private readonly checkAutoUseCase: CheckAutoBadgesUseCase,
    private readonly checkMilestoneUseCase: CheckMilestoneBadgeUseCase,
    private readonly repo: BadgesRepository,
    private readonly ladders: LadderService,
  ) {}

  /** `onlyCriteria` limits the check to the badges a change can affect; omit it to check every auto badge. */
  checkAuto(memberId: string, gymId: string, onlyCriteria?: BadgeCriteriaType[]): Promise<void> {
    return this.checkAutoUseCase.execute(memberId, gymId, onlyCriteria);
  }

  checkMilestone(
    memberId: string,
    gymId: string,
    exerciseId: string,
    weightKg: number,
  ): Promise<void> {
    return this.checkMilestoneUseCase.execute(memberId, gymId, exerciseId, weightKg);
  }

  /**
   * The member's current overload week streak, by the same rule as the overload badges (`today` is the gym's local
   * date). Only reads: no badge is judged or awarded, so showing it never triggers a new-badge popup.
   */
  overloadWeekStreak(memberId: string, timeZone: string, today: string): Promise<number> {
    return loadOverloadWeeks(this.repo, memberId, timeZone, today);
  }

  async ensureCycleExists(gymId: string): Promise<void> {
    const existing = await this.repo.getActiveCycle(gymId);
    if (!existing) {
      await this.repo.createCycle(gymId);
    }
  }

  /** Gives newly added leaderboard lifts their default bronze/silver/gold ladder. */
  ensureDefaultLadders(gymId: string): Promise<void> {
    return this.ladders.ensureDefaultLadders(gymId);
  }

  unequipExpiredBadges(): Promise<number> {
    return this.repo.unequipExpiredBadges();
  }

  getOldActiveCycles(olderThanDays: number) {
    return this.repo.getOldActiveCycles(olderThanDays);
  }
}
