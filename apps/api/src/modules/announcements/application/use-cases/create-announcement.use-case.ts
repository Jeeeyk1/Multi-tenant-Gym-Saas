import { Injectable } from '@nestjs/common';
import { AnnouncementsRepository } from '../../infrastructure/persistence/announcements.repository';
import { CacheService } from '../../../../common/cache/cache.service';
import { publishedAnnouncementsCacheKey } from '../announcements-cache';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission } from '../../../../common/auth/authorization';
import { Permission } from '../../../../common/enums';
import { assertValidExpiry } from '../../domain/announcement-dates';

export interface CreateAnnouncementInput {
  title: string;
  content: string;
  isPinned?: boolean;
  publishAt?: Date;
  expiresAt?: Date;
}

@Injectable()
export class CreateAnnouncementUseCase {
  constructor(
    private readonly repo: AnnouncementsRepository,
    private readonly cache: CacheService,
  ) {}

  async execute(gymId: string, input: CreateAnnouncementInput, caller: AuthenticatedUser, now: Date = new Date()) {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.ANNOUNCEMENTS_MANAGE);
    assertValidExpiry(input.expiresAt, input.publishAt, now);

    const status = resolveStatus(input.publishAt);
    // publish_at is when it goes live, so "publish now" stores now: the apps date and order by it.
    const publishAt = input.publishAt ?? new Date();

    const created = await this.repo.create({
      gymId,
      createdBy: caller.sub,
      title: input.title,
      content: input.content,
      status,
      isPinned: input.isPinned ?? false,
      publishAt,
      expiresAt: input.expiresAt,
    });
    await this.cache.del(publishedAnnouncementsCacheKey(gymId));
    return created;
  }
}

/**
 * publish_at null or in the past → PUBLISHED immediately.
 * publish_at in the future → SCHEDULED.
 */
function resolveStatus(publishAt?: Date): string {
  if (!publishAt || publishAt <= new Date()) return 'PUBLISHED';
  return 'SCHEDULED';
}
