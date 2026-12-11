import { Injectable } from '@nestjs/common';
import { AnnouncementsRepository } from '../../infrastructure/persistence/announcements.repository';
import { CacheService } from '../../../../common/cache/cache.service';
import { ANNOUNCEMENTS_TTL_SECONDS, publishedAnnouncementsCacheKey } from '../announcements-cache';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, hasPermission } from '../../../../common/auth/authorization';
import { Permission } from '../../../../common/enums';

@Injectable()
export class ListAnnouncementsUseCase {
  constructor(
    private readonly repo: AnnouncementsRepository,
    private readonly cache: CacheService,
  ) {}

  async execute(gymId: string, caller: AuthenticatedUser, statusFilter?: string) {
    assertGymAccess(caller, gymId);

    const canManage =
      hasPermission(caller, Permission.ANNOUNCEMENTS_MANAGE);

    // Members (no manage permission) may only see PUBLISHED — the hot, cacheable path.
    // Managers get variable filters (low traffic) — not cached.
    const announcements = canManage
      ? await this.repo.listByGym(gymId, statusFilter)
      : await this.cache.wrap(publishedAnnouncementsCacheKey(gymId), ANNOUNCEMENTS_TTL_SECONDS, () =>
          this.repo.listByGym(gymId, 'PUBLISHED'),
        );

    // The list is shared by the whole gym (and cached), so the caller's own read state is added here.
    const reads = await this.repo.readTimes(caller.sub, announcements.map((a) => a.id));
    return announcements.map((a) => ({ ...a, readAt: reads.get(a.id) ?? null }));
  }
}
