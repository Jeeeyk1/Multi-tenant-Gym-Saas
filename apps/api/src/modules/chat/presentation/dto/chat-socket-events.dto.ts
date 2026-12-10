import { IsUUID } from 'class-validator';
import { SendMessageDto } from './send-message.dto';
import { ReactToMessageDto } from './react-to-message.dto';

// Payloads of the chat socket events (chat.gateway.ts). They reuse the REST DTOs, so a message sent
// over the socket has the same limits as one sent over HTTP.
// Ids are checked as 'loose' UUIDs (like BlockUserDto): the dev fixtures use fixed ids such as
// 00000000-0000-0000-0000-000000000008 that have no version digit, which the strict check refuses.

export class ConversationEventDto {
  @IsUUID('loose')
  declare conversationId: string;
}

export class SendMessageEventDto extends SendMessageDto {
  @IsUUID('loose')
  declare conversationId: string;
}

export class DeleteMessageEventDto extends ConversationEventDto {
  @IsUUID('loose')
  declare messageId: string;
}

export class ReactToMessageEventDto extends ReactToMessageDto {
  @IsUUID('loose')
  declare conversationId: string;

  @IsUUID('loose')
  declare messageId: string;
}
