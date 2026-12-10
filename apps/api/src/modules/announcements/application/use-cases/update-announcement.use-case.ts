import { Injectable } from '@nestjs/common';
import { ForbiddenError, NotFoundError } from '../../../../common/errors';
import { AnnouncementsRepository } from '../../infrastructure/persistence/announcements.repository';
import { CacheService } from '../../../../common/cache/cache.service';
import { publishedAnnouncementsCacheKey } from '../announcements-cache';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission } from '../../../../common/auth/authorization';
import { Permission } from '../../../../common/enums';
import { assertValidExpiry } from '../../domain/announcement-dates';

export interface UpdateAnnouncementInput {
  title?: string;
  content?: string;
  isPinned?: boolean;
  publishAt?: Date | null;
  expiresAt?: Date | null;
}

const IMMUTABLE_STATUSES = ['EXPIRED', 'ARCHIVED'];

@Injectable()
export class UpdateAnnouncementUseCase {
  constructor(
    private readonly repo: AnnouncementsRepository,
    private readonly cache: CacheService,
  ) {}

  async execute(
    gymId: string,
    announcementId: string,
    input: UpdateAnnouncementInput,
    caller: AuthenticatedUser,
  ) {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.ANNOUNCEMENTS_MANAGE);

    const announcement = await this.repo.findById(announcementId, gymId);
    if (!announcement) {
      throw new NotFoundError('Announcement not found', 'ANNOUNCEMENT_NOT_FOUND');
    }

    if (IMMUTABLE_STATUSES.includes(announcement.status)) {
      throw new ForbiddenError(
        `Cannot update an announcement with status ${announcement.status}`,
        'ANNOUNCEMENT_NOT_EDITABLE',
      );
    }

    // Re-evaluate status only when publishAt is explicitly provided in the update.
    // A cleared publishAt means "publish now", which stores now as the publish time.
    const publishAt = 'publishAt' in input ? (input.publishAt ?? new Date()) : undefined;

    // A new expiry must be in the future; either date changing must keep expiry after publish.
    if ('expiresAt' in input || 'publishAt' in input) {
      assertValidExpiry(
        'expiresAt' in input ? input.expiresAt : announcement.expiresAt,
        publishAt ?? announcement.publishAt,
        'expiresAt' in input ? new Date() : undefined,
      );
    }
    const status = publishAt ? resolveStatus(publishAt) : undefined;

    const updated = await this.repo.update(announcementId, {
      title: input.title,
      content: input.content,
      isPinned: input.isPinned,
      publishAt,
      expiresAt: input.expiresAt,
      ...(status ? { status } : {}),
    });
    await this.cache.del(publishedAnnouncementsCacheKey(gymId));
    return updated;
  }
}

function resolveStatus(publishAt: Date): string {
  if (publishAt <= new Date()) return 'PUBLISHED';
  return 'SCHEDULED';
}
