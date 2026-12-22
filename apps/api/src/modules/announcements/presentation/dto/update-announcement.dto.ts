import { IsBoolean, IsDateString, IsOptional, IsString, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';
import { ANNOUNCEMENT_CONTENT_MAX_LENGTH, ANNOUNCEMENT_TITLE_MAX_LENGTH } from './create-announcement.dto';

export class UpdateAnnouncementDto {
  @IsOptional()
  @IsString()
  @MaxLength(ANNOUNCEMENT_TITLE_MAX_LENGTH)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(ANNOUNCEMENT_CONTENT_MAX_LENGTH)
  content?: string;

  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;

  @IsOptional()
  @IsDateString()
  @Type(() => String)
  publishAt?: string | null;

  @IsOptional()
  @IsDateString()
  @Type(() => String)
  expiresAt?: string | null;
}
