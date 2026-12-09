import { Injectable, Logger } from '@nestjs/common';
import { assertGymAccess, assertPermission } from '../../../../../common/auth/authorization';
import { ConflictError, NotFoundError } from '../../../../../common/errors';
import { JoinRequestStatus, Permission } from '../../../../../common/enums';
import type { AuthenticatedUser } from '../../../../../common/types/auth.types';
import { ChannelsRepository } from '../../../infrastructure/persistence/channels.repository';
import { ChatSessionsService } from '../../chat-sessions.service';
import { ChannelJoinNotifier } from '../../channel-join-notifier';

export type JoinDecision = JoinRequestStatus.APPROVED | JoinRequestStatus.DECLINED;

/**
 * Staff approve a pending request (the person joins the channel) or decline it (they can ask again later).
 * The person's open app is told either way; an approval is also pushed to their devices.
 */
@Injectable()
export class DecideJoinRequestUseCase {
  private readonly logger = new Logger(DecideJoinRequestUseCase.name);

  constructor(
    private readonly repo: ChannelsRepository,
    private readonly sessions: ChatSessionsService,
    private readonly notifier: ChannelJoinNotifier,
  ) {}

  async execute(gymId: string, requestId: string, decision: JoinDecision, caller: AuthenticatedUser) {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.CHAT_CHANNELS_MANAGE);

    const request = await this.repo.findRequest(requestId, gymId);
    if (!request) throw new NotFoundError('Join request not found', 'JOIN_REQUEST_NOT_FOUND');
    if (request.status !== JoinRequestStatus.PENDING) {
      throw new ConflictError('This request was already decided', 'JOIN_REQUEST_ALREADY_DECIDED');
    }
    if (request.conversation.archivedAt) throw new ConflictError('This channel is archived', 'CHANNEL_ARCHIVED');

    const decided =
      decision === JoinRequestStatus.APPROVED
        ? await this.repo.approveRequest(request, caller.sub)
        : await this.repo.declineRequest(request.id, caller.sub);
    if (!decided) throw new ConflictError('This request was already decided', 'JOIN_REQUEST_ALREADY_DECIDED');

    this.sessions.announceJoinDecision(gymId, request.userId, { conversationId: request.conversationId, status: decision });
    if (decision === JoinRequestStatus.APPROVED) {
      // Not awaited: Expo can be slow, and the approval is already saved.
      void this.notifier.notifyApproved(gymId, request.userId, { id: request.conversationId, name: request.conversation.name });
    }
    this.logger.log(
      `channel join request ${decision.toLowerCase()} gym=${gymId} channel=${request.conversationId} request=${request.id} by=${caller.sub}`,
    );
    return { id: request.id, status: decision };
  }
}
