import { Transform, Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { COACH_LIMITS } from '../../domain/coach-chat';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** POST .../ai/coach/messages — without `conversationId` a new chat starts. */
export class SendCoachMessageDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(COACH_LIMITS.messageMaxLength)
  message!: string;

  @IsOptional()
  @IsUUID('loose')
  conversationId?: string;
}

export class RenameCoachConversationDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(COACH_LIMITS.titleMaxLength)
  title!: string;
}

export class CoachPageQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(COACH_LIMITS.pageSizeMax)
  limit?: number;

  /** `nextCursor` from the previous page. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  before?: string;
}
