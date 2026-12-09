import { Injectable, Logger } from '@nestjs/common';
import { assertGymAccess } from '../../../../../common/auth/authorization';
import { NotFoundError } from '../../../../../common/errors';
import type { GymAuthUser } from '../../../../../common/types/auth.types';
import { ChannelsRepository } from '../../../infrastructure/persistence/channels.repository';
import { canModerateChat } from '../../conversation-access';
import { type JoinRequestView, toJoinRequestView } from '../../channel-views';

export interface JoinChannelResult {
  joined: boolean;
  joinRequest: JoinRequestView | null;
}

/**
 * A member joins an open channel straight away. A channel that needs approval gets a pending request instead, which
 * staff approve or decline; asking again while one is pending returns that request. Moderators never wait.
 */
@Injectable()
export class JoinChannelUseCase {
  private readonly logger = new Logger(JoinChannelUseCase.name);

  constructor(private readonly repo: ChannelsRepository) {}

  async execute(gymId: string, channelId: string, caller: GymAuthUser): Promise<JoinChannelResult> {
    assertGymAccess(caller, gymId);

    const channel = await this.repo.findChannel(channelId, gymId);
    if (!channel || channel.archivedAt) throw new NotFoundError('Channel not found', 'CHANNEL_NOT_FOUND');

    if (await this.repo.isMember(channelId, caller.sub)) return { joined: true, joinRequest: null };

    if (channel.isDefault || !channel.requiresApproval || canModerateChat(caller)) {
      await this.repo.addMember(channelId, caller.sub);
      this.logger.log(`channel joined gym=${gymId} channel=${channelId} user=${caller.sub}`);
      return { joined: true, joinRequest: null };
    }

    const request = await this.repo.createRequest({ gymId, channelId, userId: caller.sub });
    this.logger.log(`channel join requested gym=${gymId} channel=${channelId} user=${caller.sub} request=${request.id}`);
    return { joined: false, joinRequest: toJoinRequestView(request) };
  }
}
