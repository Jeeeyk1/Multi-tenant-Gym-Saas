import { IsUUID } from 'class-validator';
import { SendMessageDto } from './send-message.dto';
import { ReactToMessageDto } from './react-to-message.dto';

// Payloads of the chat socket events (chat.gateway.ts). They reuse the REST DTOs, so a message sent
// over the socket has the same limits as one sent over HTTP. Ids are checked for UUID shape only ('loose'), like
// the REST routes, so seeded ids that aren't version 4 (e.g. the dev gym's General) work over the socket too.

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
