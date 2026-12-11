import { RateLimiterService } from '../../common/rate-limiter/rate-limiter.service';
import { ChatRateLimits } from './application/chat-rate-limits';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { ChatRepository } from './infrastructure/persistence/chat.repository';
import { ListMessagesUseCase } from './application/use-cases/list-messages.use-case';
import { SendMessageUseCase } from './application/use-cases/send-message.use-case';
import { DeleteMessageUseCase } from './application/use-cases/delete-message.use-case';
import { ReactToMessageUseCase } from './application/use-cases/react-to-message.use-case';
import { MarkConversationReadUseCase } from './application/use-cases/mark-conversation-read.use-case';
import { ChatController } from './presentation/controllers/chat.controller';
import { ConversationsController } from './presentation/controllers/conversations.controller';
import { ChatGateway } from './chat.gateway';
import { ChatSessionsService } from './application/chat-sessions.service';
import { ChatSafetyRepository } from './infrastructure/persistence/chat-safety.repository';
import { CommunityRulesPolicy } from './application/community-rules.policy';
import { ReportMessageUseCase } from './application/use-cases/report-message.use-case';
import { BlockUserUseCase } from './application/use-cases/block-user.use-case';
import { UnblockUserUseCase } from './application/use-cases/unblock-user.use-case';
import { ListBlocksUseCase } from './application/use-cases/list-blocks.use-case';
import { AcceptCommunityRulesUseCase, GetCommunityRulesUseCase } from './application/use-cases/community-rules.use-case';
import { ListReportsUseCase } from './application/use-cases/list-reports.use-case';
import { ResolveReportUseCase } from './application/use-cases/resolve-report.use-case';
import { ChatSafetyController } from './presentation/controllers/chat-safety.controller';
import { ChannelsRepository } from './infrastructure/persistence/channels.repository';
import { ListChannelsUseCase } from './application/use-cases/channels/list-channels.use-case';
import { CreateChannelUseCase } from './application/use-cases/channels/create-channel.use-case';
import { UpdateChannelUseCase } from './application/use-cases/channels/update-channel.use-case';
import { ArchiveChannelUseCase, RestoreChannelUseCase } from './application/use-cases/channels/archive-channel.use-case';
import { JoinChannelUseCase } from './application/use-cases/channels/join-channel.use-case';
import { CancelJoinRequestUseCase } from './application/use-cases/channels/cancel-join-request.use-case';
import { LeaveChannelUseCase } from './application/use-cases/channels/leave-channel.use-case';
import { ListJoinRequestsUseCase } from './application/use-cases/channels/list-join-requests.use-case';
import { DecideJoinRequestUseCase } from './application/use-cases/channels/decide-join-request.use-case';
import { ChannelsController } from './presentation/controllers/channels.controller';
import { ChannelJoinNotifier } from './application/channel-join-notifier';

@Module({
  imports: [PrismaModule],
  providers: [
    RateLimiterService,
    ChatRateLimits,
    ChatRepository,
    ListMessagesUseCase,
    SendMessageUseCase,
    DeleteMessageUseCase,
    ReactToMessageUseCase,
    MarkConversationReadUseCase,
    ChatGateway,
    ChatSessionsService,
    ChatSafetyRepository,
    CommunityRulesPolicy,
    ReportMessageUseCase,
    BlockUserUseCase,
    UnblockUserUseCase,
    ListBlocksUseCase,
    GetCommunityRulesUseCase,
    AcceptCommunityRulesUseCase,
    ListReportsUseCase,
    ResolveReportUseCase,
    ChannelsRepository,
    ListChannelsUseCase,
    CreateChannelUseCase,
    UpdateChannelUseCase,
    ArchiveChannelUseCase,
    RestoreChannelUseCase,
    JoinChannelUseCase,
    CancelJoinRequestUseCase,
    LeaveChannelUseCase,
    ListJoinRequestsUseCase,
    DecideJoinRequestUseCase,
    ChannelJoinNotifier,
  ],
  controllers: [ChatController, ConversationsController, ChatSafetyController, ChannelsController],
  exports: [ChatSessionsService],
})
export class ChatModule {}
