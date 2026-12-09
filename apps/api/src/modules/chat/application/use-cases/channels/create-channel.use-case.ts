import { Injectable, Logger } from '@nestjs/common';
import { assertGymAccess, assertPermission } from '../../../../../common/auth/authorization';
import { ConflictError } from '../../../../../common/errors';
import { Permission } from '../../../../../common/enums';
import type { AuthenticatedUser } from '../../../../../common/types/auth.types';
import { ChannelsRepository } from '../../../infrastructure/persistence/channels.repository';
import { MAX_ACTIVE_CHANNELS } from '../../../domain/channel-rules';
import { type ChannelSummary, toChannelSummary } from '../../channel-views';
import { channelDescription, channelName } from './channel-input';

/** Staff add a community channel. Names are unique per gym, ignoring case. */
@Injectable()
export class CreateChannelUseCase {
  private readonly logger = new Logger(CreateChannelUseCase.name);

  constructor(private readonly repo: ChannelsRepository) {}

  async execute(
    gymId: string,
    input: { name: string; description?: string | null; requiresApproval?: boolean },
    caller: AuthenticatedUser,
  ): Promise<ChannelSummary> {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.CHAT_CHANNELS_MANAGE);

    const name = channelName(input.name);
    const description = channelDescription(input.description);

    if ((await this.repo.countActiveChannels(gymId)) >= MAX_ACTIVE_CHANNELS) {
      throw new ConflictError(`A gym can have up to ${MAX_ACTIVE_CHANNELS} channels`, 'CHANNEL_LIMIT_REACHED');
    }
    if (await this.repo.findChannelByName(gymId, name)) {
      throw new ConflictError('A channel with this name already exists', 'CHANNEL_NAME_TAKEN');
    }

    const channel = await this.repo.createChannel({
      gymId,
      name,
      description,
      requiresApproval: input.requiresApproval ?? false,
      createdBy: caller.sub,
    });
    if (!channel) throw new ConflictError('A channel with this name already exists', 'CHANNEL_NAME_TAKEN');

    this.logger.log(`channel created gym=${gymId} channel=${channel.id} approval=${channel.requiresApproval} by=${caller.sub}`);
    return toChannelSummary(channel);
  }
}
