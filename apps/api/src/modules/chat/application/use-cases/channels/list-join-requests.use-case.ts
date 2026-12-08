import { Injectable } from '@nestjs/common';
import { assertGymAccess, assertPermission } from '../../../../../common/auth/authorization';
import { NotFoundError } from '../../../../../common/errors';
import { Permission } from '../../../../../common/enums';
import type { AuthenticatedUser } from '../../../../../common/types/auth.types';
import { ChannelsRepository } from '../../../infrastructure/persistence/channels.repository';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

export interface PendingJoinRequest {
  id: string;
  createdAt: Date;
  user: { id: string; fullName: string };
  channel: { id: string; name: string };
}

export interface JoinRequestPage {
  data: PendingJoinRequest[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

/** The staff queue of pending join requests, oldest first, optionally for one channel. Archived channels are left out. */
@Injectable()
export class ListJoinRequestsUseCase {
  constructor(private readonly repo: ChannelsRepository) {}

  async execute(
    gymId: string,
    query: { page?: number; limit?: number; channelId?: string },
    caller: AuthenticatedUser,
  ): Promise<JoinRequestPage> {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.CHAT_CHANNELS_MANAGE);

    if (query.channelId && !(await this.repo.findChannel(query.channelId, gymId))) {
      throw new NotFoundError('Channel not found', 'CHANNEL_NOT_FOUND');
    }

    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(MAX_LIMIT, Math.max(1, query.limit ?? DEFAULT_LIMIT));
    const { rows, total } = await this.repo.pendingRequests(gymId, {
      skip: (page - 1) * limit,
      take: limit,
      channelId: query.channelId,
    });
    return {
      data: rows.map((row) => ({
        id: row.id,
        createdAt: row.createdAt,
        user: row.user,
        channel: { id: row.conversation.id, name: row.conversation.name ?? '' },
      })),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }
}
