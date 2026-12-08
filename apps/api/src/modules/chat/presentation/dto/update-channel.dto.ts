import { IsBoolean, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { CHANNEL_DESCRIPTION_MAX, CHANNEL_NAME_MAX, CHANNEL_NAME_MIN } from '../../domain/channel-rules';

/** Only the fields sent change. `description: null` (or "") clears it. */
export class UpdateChannelDto {
  @IsOptional()
  @IsString()
  @MinLength(CHANNEL_NAME_MIN)
  @MaxLength(CHANNEL_NAME_MAX)
  name?: string;

  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(CHANNEL_DESCRIPTION_MAX)
  description?: string | null;

  @IsOptional()
  @IsBoolean()
  requiresApproval?: boolean;
}
