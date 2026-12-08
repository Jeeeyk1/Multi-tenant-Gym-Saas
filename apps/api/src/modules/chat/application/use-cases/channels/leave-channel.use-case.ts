import { Injectable, Logger } from '@nestjs/common';
import { assertGymAccess } from '../../../../../common/auth/authorization';
import { NotFoundError, ValidationError } from '../../../../../common/errors';
import type { GymAuthUser } from '../../../../../common/types/auth.types';
import { ChannelsRepository } from '../../../infrastructure/persistence/channels.repository';
import { ChatSessionsService } from '../../chat-sessions.service';

/** A member leaves a channel. Everyone stays in General. Leaving a channel you're not in changes nothing. */
@Injectable()
export class LeaveChannelUseCase {
  private readonly logger = new Logger(LeaveChannelUseCase.name);

  constructor(
    private readonly repo: ChannelsRepository,
    private readonly sessions: ChatSessionsService,
  ) {}

  async execute(gymId: string, channelId: string, caller: GymAuthUser): Promise<void> {
    assertGymAccess(caller, gymId);

    const channel = await this.repo.findChannel(channelId, gymId);
    if (!channel) throw new NotFoundError('Channel not found', 'CHANNEL_NOT_FOUND');
    if (channel.isDefault) throw new ValidationError('Everyone stays in General', 'CANNOT_LEAVE_DEFAULT_CHANNEL');

    await this.repo.removeMember(channelId, caller.sub);
    // Their open sockets stop getting this channel's live messages.
    this.sessions.removeFromChannel(gymId, caller.sub, channelId);
    this.logger.log(`channel left gym=${gymId} channel=${channelId} user=${caller.sub}`);
  }
}
