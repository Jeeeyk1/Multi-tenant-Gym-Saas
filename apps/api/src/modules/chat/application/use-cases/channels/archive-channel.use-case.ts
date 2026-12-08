import { Injectable, Logger } from '@nestjs/common';
import { assertGymAccess, assertPermission } from '../../../../../common/auth/authorization';
import { ConflictError, NotFoundError, ValidationError } from '../../../../../common/errors';
import { Permission } from '../../../../../common/enums';
import type { AuthenticatedUser } from '../../../../../common/types/auth.types';
import { ChannelsRepository } from '../../../infrastructure/persistence/channels.repository';
import { MAX_ACTIVE_CHANNELS } from '../../../domain/channel-rules';
import { ChatSessionsService } from '../../chat-sessions.service';
import { type ChannelSummary, toChannelSummary } from '../../channel-views';

/**
 * Archiving hides a channel from members (lists, history and posting) and keeps its messages for moderators.
 * General can't be archived. Archiving twice changes nothing.
 */
@Injectable()
export class ArchiveChannelUseCase {
  private readonly logger = new Logger(ArchiveChannelUseCase.name);

  constructor(
    private readonly repo: ChannelsRepository,
    private readonly sessions: ChatSessionsService,
  ) {}

  async execute(gymId: string, channelId: string, caller: AuthenticatedUser): Promise<ChannelSummary> {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.CHAT_CHANNELS_MANAGE);

    const channel = await this.repo.findChannel(channelId, gymId);
    if (!channel) throw new NotFoundError('Channel not found', 'CHANNEL_NOT_FOUND');
    if (channel.isDefault) throw new ValidationError("General can't be archived", 'CANNOT_ARCHIVE_DEFAULT_CHANNEL');
    if (channel.archivedAt) return toChannelSummary(channel);

    const archived = await this.repo.setArchivedAt(channelId, new Date());
    // Open chats stop getting live messages; members can't join again, and moderators re-join when they open it.
    this.sessions.closeChannel(channelId);
    this.logger.log(`channel archived gym=${gymId} channel=${channelId} by=${caller.sub}`);
    return toChannelSummary(archived);
  }
}

/** Brings an archived channel back, with its members and history. Restoring twice changes nothing. */
@Injectable()
export class RestoreChannelUseCase {
  private readonly logger = new Logger(RestoreChannelUseCase.name);

  constructor(private readonly repo: ChannelsRepository) {}

  async execute(gymId: string, channelId: string, caller: AuthenticatedUser): Promise<ChannelSummary> {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.CHAT_CHANNELS_MANAGE);

    const channel = await this.repo.findChannel(channelId, gymId);
    if (!channel) throw new NotFoundError('Channel not found', 'CHANNEL_NOT_FOUND');
    if (!channel.archivedAt) return toChannelSummary(channel);
    if ((await this.repo.countActiveChannels(gymId)) >= MAX_ACTIVE_CHANNELS) {
      throw new ConflictError(`A gym can have up to ${MAX_ACTIVE_CHANNELS} channels`, 'CHANNEL_LIMIT_REACHED');
    }

    const restored = await this.repo.setArchivedAt(channelId, null);
    this.logger.log(`channel restored gym=${gymId} channel=${channelId} by=${caller.sub}`);
    return toChannelSummary(restored);
  }
}
