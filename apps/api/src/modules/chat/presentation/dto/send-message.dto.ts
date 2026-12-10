import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class SendMessageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  content!: string;

  @IsOptional()
  // 'loose', like the socket payloads: dev fixture message ids have no version digit.
  @IsUUID('loose')
  replyToId?: string;
}
