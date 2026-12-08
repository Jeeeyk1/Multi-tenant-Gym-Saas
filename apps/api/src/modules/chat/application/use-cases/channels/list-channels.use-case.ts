import { Injectable } from '@nestjs/common';
import { assertGymAccess, assertPermission } from '../../../../../common/auth/authorization';
import { JoinRequestStatus, Permission } from '../../../../../common/enums';
import type { GymAuthUser } from '../../../../../common/types/auth.types';
import { ChannelsRepository } from '../../../infrastructure/persistence/channels.repository';
import { canModerateChat } from '../../conversation-access';
import { type ChannelView, toChannelSummary, toJoinRequestView } from '../../channel-views';

/**
 * The gym's channels for the caller: General first, then the rest by name, each with whether they're in it, their
 * pending or declined request, the member count and their unread count. Archived channels are a separate list for
 * staff who manage channels.
 */
@Injectable()
export class ListChannelsUseCase {
  constructor(private readonly repo: ChannelsRepository) {}

  async execute(gymId: string, caller: GymAuthUser, opts: { archived?: boolean } = {}): Promise<ChannelView[]> {
    assertGymAccess(caller, gymId);
    const archived = opts.archived ?? false;
    if (archived) assertPermission(caller, Permission.CHAT_CHANNELS_MANAGE);

    const channels = await this.repo.listChannels(gymId, { archived });
    const ids = channels.map((channel) => channel.id);
    const [memberCounts, memberships, unread, requests] = await Promise.all([
      this.repo.memberCounts(ids),
      this.repo.memberships(caller.sub, ids),
      this.repo.unreadCounts(gymId, caller.sub),
      this.repo.latestRequests(gymId, caller.sub),
    ]);
    const moderator = canModerateChat(caller);

    return channels.map((channel) => {
      const membership = memberships.get(channel.id);
      const joined = channel.isDefault || moderator || membership !== undefined;
      const request = requests.get(channel.id);
      const openRequest =
        !joined && request && (request.status === JoinRequestStatus.PENDING || request.status === JoinRequestStatus.DECLINED)
          ? toJoinRequestView(request)
          : null;
      return {
        ...toChannelSummary(channel),
        memberCount: memberCounts.get(channel.id) ?? 0,
        joined,
        joinRequest: openRequest,
        unreadCount: membership ? (unread.get(channel.id) ?? 0) : 0,
        lastReadAt: membership?.lastReadAt ?? null,
      };
    });
  }
}
