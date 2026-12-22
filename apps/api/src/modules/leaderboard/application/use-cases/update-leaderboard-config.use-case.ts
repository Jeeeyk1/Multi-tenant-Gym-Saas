import { Injectable, Logger } from '@nestjs/common';
import { NotFoundError } from '../../../../common/errors';
import { LeaderboardRepository } from '../../infrastructure/persistence/leaderboard.repository';
import { BadgesService } from '../../../badges/badges.service';
import { CacheService } from '../../../../common/cache/cache.service';
import { leaderboardCacheKey } from '../leaderboard-cache';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission } from '../../../../common/auth/authorization';
import { Permission } from '../../../../common/enums';

interface ConfigItem {
  exerciseId: string;
  isActive: boolean;
  displayOrder: number;
}

@Injectable()
export class UpdateLeaderboardConfigUseCase {
  private readonly logger = new Logger(UpdateLeaderboardConfigUseCase.name);

  constructor(
    private readonly repo: LeaderboardRepository,
    private readonly badges: BadgesService,
    private readonly cache: CacheService,
  ) {}

  async execute(gymId: string, items: ConfigItem[], caller: AuthenticatedUser) {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.LEADERBOARD_MANAGE);

    // Every lift is checked before anything is written, so a refused one leaves the config as it was.
    for (const item of items) {
      const exercise = await this.repo.findExerciseById(item.exerciseId);
      if (!exercise || !exercise.isActive) {
        throw new NotFoundError(
          `Exercise ${item.exerciseId} not found`,
          'EXERCISE_NOT_FOUND',
        );
      }
      if (exercise.gymId !== null && exercise.gymId !== gymId) {
        throw new NotFoundError(
          `Exercise ${item.exerciseId} not found`,
          'EXERCISE_NOT_FOUND',
        );
      }
    }
    // The list is the whole config: a lift left out is switched off (the web sends only the enabled ones).
    await this.repo.replaceLeaderboardConfig(gymId, items, caller.sub);

    // Enabled exercises / ordering changed — bust the cached board for this gym.
    await this.cache.del(leaderboardCacheKey(gymId));

    const hasActiveItem = items.some((i) => i.isActive);
    if (hasActiveItem) {
      // The config is already saved; a failure here is logged and retried on next use.
      await this.badges.ensureCycleExists(gymId).catch((err) => this.logError('cycle', gymId, err));
      // Newly enabled lifts get a default bronze/silver/gold ladder.
      await this.badges.ensureDefaultLadders(gymId).catch((err) => this.logError('ladders', gymId, err));
    }

    return this.repo.getLeaderboardConfig(gymId);
  }

  private logError(step: string, gymId: string, err: unknown) {
    this.logger.error(`leaderboard ${step} setup failed gym=${gymId}`, err instanceof Error ? err.stack : String(err));
  }
}
