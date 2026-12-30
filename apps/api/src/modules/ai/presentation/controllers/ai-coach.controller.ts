import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard';
import { MemberSelfGuard } from '../../../../common/guards/member-self.guard';
import { IdempotencyInterceptor } from '../../../../common/idempotency/idempotency.interceptor';
import { SendCoachMessageUseCase } from '../../application/use-cases/coach/send-coach-message.use-case';
import {
  DeleteCoachConversationUseCase,
  GetCoachConversationUseCase,
  ListCoachConversationsUseCase,
  RenameCoachConversationUseCase,
} from '../../application/use-cases/coach/coach-conversations.use-cases';
import { CoachPageQueryDto, RenameCoachConversationDto, SendCoachMessageDto } from '../dto/coach-chat.dto';
import { RequireActiveMembership } from '../../../members/application/require-active-membership.decorator';
import { UuidParamPipe } from '../../../../common/pipes/uuid-param.pipe';

/**
 * The member's AI coach chat. Self only: staff and org tokens can't read or write a member's chats
 * (MemberSelfGuard), the same rule as the health-based fitness plan.
 */
@Controller('gyms/:gymId/members/:memberId/ai/coach')
@UseGuards(JwtAuthGuard, MemberSelfGuard)
export class AiCoachController {
  constructor(
    private readonly sendMessage: SendCoachMessageUseCase,
    private readonly listConversations: ListCoachConversationsUseCase,
    private readonly getConversation: GetCoachConversationUseCase,
    private readonly renameConversation: RenameCoachConversationUseCase,
    private readonly deleteConversation: DeleteCoachConversationUseCase,
  ) {}

  /** GET .../ai/coach/conversations — the member's chats, most recent first. */
  @Get('conversations')
  list(@Param('gymId') gymId: string, @Param('memberId') memberId: string, @Query() query: CoachPageQueryDto) {
    return this.listConversations.execute(memberId, gymId, query);
  }

  /** POST .../ai/coach/messages — send a message; starts a chat when `conversationId` is left out. */
  @Post('messages')
  @RequireActiveMembership()
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(IdempotencyInterceptor)
  send(@Param('gymId') gymId: string, @Param('memberId') memberId: string, @Body() dto: SendCoachMessageDto) {
    return this.sendMessage.execute(memberId, gymId, { message: dto.message, conversationId: dto.conversationId });
  }

  /** GET .../ai/coach/conversations/:conversationId — the chat and a page of its messages. */
  @Get('conversations/:conversationId')
  get(
    @Param('gymId') gymId: string,
    @Param('memberId') memberId: string,
    @Param('conversationId', UuidParamPipe) conversationId: string,
    @Query() query: CoachPageQueryDto,
  ) {
    return this.getConversation.execute(memberId, gymId, conversationId, query);
  }

  @Patch('conversations/:conversationId')
  @RequireActiveMembership()
  rename(
    @Param('gymId') gymId: string,
    @Param('memberId') memberId: string,
    @Param('conversationId', UuidParamPipe) conversationId: string,
    @Body() dto: RenameCoachConversationDto,
  ) {
    return this.renameConversation.execute(memberId, gymId, conversationId, dto.title);
  }

  @Delete('conversations/:conversationId')
  @RequireActiveMembership()
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('gymId') gymId: string,
    @Param('memberId') memberId: string,
    @Param('conversationId', UuidParamPipe) conversationId: string,
  ): Promise<void> {
    await this.deleteConversation.execute(memberId, gymId, conversationId);
  }
}
