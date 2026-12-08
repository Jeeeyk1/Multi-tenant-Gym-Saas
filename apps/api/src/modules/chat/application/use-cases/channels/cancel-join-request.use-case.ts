import { Injectable, Logger } from '@nestjs/common';
import { assertGymAccess } from '../../../../../common/auth/authorization';
import { NotFoundError } from '../../../../../common/errors';
import type { GymAuthUser } from '../../../../../common/types/auth.types';
import { ChannelsRepository } from '../../../infrastructure/persistence/channels.repository';

/** A member withdraws their pending request to join a channel. */
@Injectable()
export class CancelJoinRequestUseCase {
  private readonly logger = new Logger(CancelJoinRequestUseCase.name);

  constructor(private readonly repo: ChannelsRepository) {}

  async execute(gymId: string, channelId: string, caller: GymAuthUser): Promise<void> {
    assertGymAccess(caller, gymId);

    const channel = await this.repo.findChannel(channelId, gymId);
    if (!channel) throw new NotFoundError('Channel not found', 'CHANNEL_NOT_FOUND');
    if (!(await this.repo.cancelPendingRequest(channelId, caller.sub))) {
      throw new NotFoundError('No pending request for this channel', 'JOIN_REQUEST_NOT_FOUND');
    }
    this.logger.log(`channel join request cancelled gym=${gymId} channel=${channelId} user=${caller.sub}`);
  }
}
