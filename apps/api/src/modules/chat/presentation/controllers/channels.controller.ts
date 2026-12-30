import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator';
import { ForbiddenError } from '../../../../common/errors';
import { JoinRequestStatus } from '../../../../common/enums';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { ListChannelsUseCase } from '../../application/use-cases/channels/list-channels.use-case';
import { CreateChannelUseCase } from '../../application/use-cases/channels/create-channel.use-case';
import { UpdateChannelUseCase } from '../../application/use-cases/channels/update-channel.use-case';
import { ArchiveChannelUseCase, RestoreChannelUseCase } from '../../application/use-cases/channels/archive-channel.use-case';
import { JoinChannelUseCase } from '../../application/use-cases/channels/join-channel.use-case';
import { CancelJoinRequestUseCase } from '../../application/use-cases/channels/cancel-join-request.use-case';
import { LeaveChannelUseCase } from '../../application/use-cases/channels/leave-channel.use-case';
import { ListJoinRequestsUseCase } from '../../application/use-cases/channels/list-join-requests.use-case';
import { DecideJoinRequestUseCase } from '../../application/use-cases/channels/decide-join-request.use-case';
import { CreateChannelDto } from '../dto/create-channel.dto';
import { UpdateChannelDto } from '../dto/update-channel.dto';
import { ListJoinRequestsQueryDto } from '../dto/list-join-requests-query.dto';
import { RequireActiveMembership } from '../../../members/application/require-active-membership.decorator';
import { UuidParamPipe } from '../../../../common/pipes/uuid-param.pipe';

/**
 * Community channels. Everyone is in General; members browse and join the rest (some need staff approval).
 * Creating, editing, archiving and deciding join requests need chat.channels.manage.
 * Messages in a channel use the conversation routes (/gyms/:gymId/conversations/:conversationId/...).
 */
@Controller('gyms/:gymId/channels')
@UseGuards(JwtAuthGuard)
export class ChannelsController {
  constructor(
    private readonly listChannels: ListChannelsUseCase,
    private readonly createChannel: CreateChannelUseCase,
    private readonly updateChannel: UpdateChannelUseCase,
    private readonly archiveChannel: ArchiveChannelUseCase,
    private readonly restoreChannel: RestoreChannelUseCase,
    private readonly joinChannel: JoinChannelUseCase,
    private readonly cancelJoinRequest: CancelJoinRequestUseCase,
    private readonly leaveChannel: LeaveChannelUseCase,
    private readonly listJoinRequests: ListJoinRequestsUseCase,
    private readonly decideJoinRequest: DecideJoinRequestUseCase,
  ) {}

  /** GET /gyms/:gymId/channels — General first, then the rest, with joined, request, member and unread counts. */
  @Get()
  list(@Param('gymId') gymId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.listChannels.execute(gymId, this.asGymUser(user));
  }

  /** GET /gyms/:gymId/channels/archived — archived channels (chat.channels.manage). */
  @Get('archived')
  listArchived(@Param('gymId') gymId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.listChannels.execute(gymId, this.asGymUser(user), { archived: true });
  }

  /** POST /gyms/:gymId/channels (chat.channels.manage) */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Param('gymId') gymId: string, @Body() dto: CreateChannelDto, @CurrentUser() user: AuthenticatedUser) {
    return this.createChannel.execute(gymId, dto, user);
  }

  /** GET /gyms/:gymId/channels/join-requests?page=&limit=&channelId= — pending requests (chat.channels.manage). */
  @Get('join-requests')
  joinRequests(@Param('gymId') gymId: string, @Query() query: ListJoinRequestsQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.listJoinRequests.execute(gymId, query, user);
  }

  /** POST /gyms/:gymId/channels/join-requests/:requestId/approve */
  @Post('join-requests/:requestId/approve')
  @HttpCode(HttpStatus.OK)
  approve(
    @Param('gymId') gymId: string,
    @Param('requestId', UuidParamPipe) requestId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.decideJoinRequest.execute(gymId, requestId, JoinRequestStatus.APPROVED, user);
  }

  /** POST /gyms/:gymId/channels/join-requests/:requestId/decline */
  @Post('join-requests/:requestId/decline')
  @HttpCode(HttpStatus.OK)
  decline(
    @Param('gymId') gymId: string,
    @Param('requestId', UuidParamPipe) requestId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.decideJoinRequest.execute(gymId, requestId, JoinRequestStatus.DECLINED, user);
  }

  /** PATCH /gyms/:gymId/channels/:channelId (chat.channels.manage) */
  @Patch(':channelId')
  update(
    @Param('gymId') gymId: string,
    @Param('channelId', UuidParamPipe) channelId: string,
    @Body() dto: UpdateChannelDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.updateChannel.execute(gymId, channelId, dto, user);
  }

  /** POST /gyms/:gymId/channels/:channelId/archive (chat.channels.manage) */
  @Post(':channelId/archive')
  @HttpCode(HttpStatus.OK)
  archive(@Param('gymId') gymId: string, @Param('channelId', UuidParamPipe) channelId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.archiveChannel.execute(gymId, channelId, user);
  }

  /** POST /gyms/:gymId/channels/:channelId/restore (chat.channels.manage) */
  @Post(':channelId/restore')
  @HttpCode(HttpStatus.OK)
  restore(@Param('gymId') gymId: string, @Param('channelId', UuidParamPipe) channelId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.restoreChannel.execute(gymId, channelId, user);
  }

  /** POST /gyms/:gymId/channels/:channelId/join — joins an open channel, or asks to join one that needs approval. */
  @Post(':channelId/join')
  @RequireActiveMembership()
  @HttpCode(HttpStatus.OK)
  join(@Param('gymId') gymId: string, @Param('channelId', UuidParamPipe) channelId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.joinChannel.execute(gymId, channelId, this.asGymUser(user));
  }

  /** DELETE /gyms/:gymId/channels/:channelId/join-request — withdraws the caller's pending request. */
  @Delete(':channelId/join-request')
  @HttpCode(HttpStatus.NO_CONTENT)
  async cancel(@Param('gymId') gymId: string, @Param('channelId', UuidParamPipe) channelId: string, @CurrentUser() user: AuthenticatedUser) {
    await this.cancelJoinRequest.execute(gymId, channelId, this.asGymUser(user));
  }

  /** POST /gyms/:gymId/channels/:channelId/leave — any channel except General. */
  @Post(':channelId/leave')
  @HttpCode(HttpStatus.NO_CONTENT)
  async leave(@Param('gymId') gymId: string, @Param('channelId', UuidParamPipe) channelId: string, @CurrentUser() user: AuthenticatedUser) {
    await this.leaveChannel.execute(gymId, channelId, this.asGymUser(user));
  }

  /** Joining, leaving and the channel list are about the caller's own place in chat, so they need a gym token. */
  private asGymUser(user: AuthenticatedUser) {
    if (user.type !== 'gym') {
      throw new ForbiddenError('Only gym users can access chat', 'GYM_ACCESS_DENIED');
    }
    return user;
  }
}
