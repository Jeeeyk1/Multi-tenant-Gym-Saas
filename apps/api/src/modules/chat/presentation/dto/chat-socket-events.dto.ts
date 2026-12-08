import { IsUUID } from 'class-validator';
import { SendMessageDto } from './send-message.dto';
import { ReactToMessageDto } from './react-to-message.dto';

// Payloads of the chat socket events (chat.gateway.ts). They reuse the REST DTOs, so a message sent
// over the socket has the same limits as one sent over HTTP.

export class ConversationEventDto {
  @IsUUID()
  declare conversationId: string;
}

export class SendMessageEventDto extends SendMessageDto {
  @IsUUID()
  declare conversationId: string;
}

export class DeleteMessageEventDto extends ConversationEventDto {
  @IsUUID()
  declare messageId: string;
}

export class ReactToMessageEventDto extends ReactToMessageDto {
  @IsUUID()
  declare conversationId: string;

  @IsUUID()
  declare messageId: string;
}
