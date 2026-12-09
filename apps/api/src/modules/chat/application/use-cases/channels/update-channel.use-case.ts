import { Injectable, Logger } from '@nestjs/common';
import { assertGymAccess, assertPermission } from '../../../../../common/auth/authorization';
import { ConflictError, NotFoundError, ValidationError } from '../../../../../common/errors';
import { JoinRequestStatus, Permission } from '../../../../../common/enums';
import type { AuthenticatedUser } from '../../../../../common/types/auth.types';
import { ChannelsRepository } from '../../../infrastructure/persistence/channels.repository';
import { type ChannelSummary, toChannelSummary } from '../../channel-views';
import { channelDescription, channelName } from './channel-input';
import { ChatSessionsService } from '../../chat-sessions.service';
import { ChannelJoinNotifier } from '../../channel-join-notifier';

/**
 * Staff change a channel's name, description or approval setting. General can be renamed but is always open.
 * Switching approval off lets everyone who was waiting in; each of them gets the same socket event and push
 * as an explicit approval.
 */
@Injectable()
export class UpdateChannelUseCase {
  private readonly logger = new Logger(UpdateChannelUseCase.name);

  constructor(
    private readonly repo: ChannelsRepository,
    private readonly sessions: ChatSessionsService,
    private readonly notifier: ChannelJoinNotifier,
  ) {}

  async execute(
    gymId: string,
    channelId: string,
    input: { name?: string; description?: string | null; requiresApproval?: boolean },
    caller: AuthenticatedUser,
  ): Promise<ChannelSummary> {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.CHAT_CHANNELS_MANAGE);

    const channel = await this.repo.findChannel(channelId, gymId);
    if (!channel) throw new NotFoundError('Channel not found', 'CHANNEL_NOT_FOUND');
    if (channel.archivedAt) throw new ConflictError('Restore this channel before editing it', 'CHANNEL_ARCHIVED');
    if (channel.isDefault && input.requiresApproval === true) {
      throw new ValidationError("Everyone is in General, so it can't need approval", 'DEFAULT_CHANNEL_ALWAYS_OPEN');
    }

    const changes: { name?: string; description?: string | null; requiresApproval?: boolean } = {};
    if (input.name !== undefined) {
      const name = channelName(input.name);
      if (name !== channel.name) {
        if (await this.repo.findChannelByName(gymId, name, channelId)) {
          throw new ConflictError('A channel with this name already exists', 'CHANNEL_NAME_TAKEN');
        }
        changes.name = name;
      }
    }
    if (input.description !== undefined) changes.description = channelDescription(input.description);
    if (input.requiresApproval !== undefined && input.requiresApproval !== channel.requiresApproval) {
      changes.requiresApproval = input.requiresApproval;
    }
    if (Object.keys(changes).length === 0) return toChannelSummary(channel);

    const admitPendingBy = changes.requiresApproval === false ? caller.sub : undefined;
    const result = await this.repo.updateChannel(channelId, changes, admitPendingBy);
    if (!result) throw new ConflictError('A channel with this name already exists', 'CHANNEL_NAME_TAKEN');
    const { channel: updated, admittedUserIds } = result;

    for (const userId of admittedUserIds) {
      this.sessions.announceJoinDecision(gymId, userId, { conversationId: channelId, status: JoinRequestStatus.APPROVED });
      // Not awaited: Expo can be slow, and the approvals are already saved. The notifier never throws.
      void this.notifier.notifyApproved(gymId, userId, { id: channelId, name: updated.name });
    }

    this.logger.log(
      `channel updated gym=${gymId} channel=${channelId} fields=${Object.keys(changes).join(',')} admitted=${admittedUserIds.length} by=${caller.sub}`,
    );
    return toChannelSummary(updated);
  }
}
