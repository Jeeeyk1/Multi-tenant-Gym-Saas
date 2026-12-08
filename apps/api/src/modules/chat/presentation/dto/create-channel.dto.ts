import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CHANNEL_DESCRIPTION_MAX, CHANNEL_NAME_MAX, CHANNEL_NAME_MIN } from '../../domain/channel-rules';

export class CreateChannelDto {
  @IsString()
  @MinLength(CHANNEL_NAME_MIN)
  @MaxLength(CHANNEL_NAME_MAX)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(CHANNEL_DESCRIPTION_MAX)
  description?: string;

  @IsOptional()
  @IsBoolean()
  requiresApproval?: boolean;
}
