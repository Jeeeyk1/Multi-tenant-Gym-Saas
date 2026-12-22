import { IsBoolean, IsDateString, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';

/** announcements.title is varchar(255); a headline is far shorter. */
export const ANNOUNCEMENT_TITLE_MAX_LENGTH = 200;
export const ANNOUNCEMENT_CONTENT_MAX_LENGTH = 10_000;

export class CreateAnnouncementDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(ANNOUNCEMENT_TITLE_MAX_LENGTH)
  title!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(ANNOUNCEMENT_CONTENT_MAX_LENGTH)
  content!: string;

  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;

  @IsOptional()
  @IsDateString()
  @Type(() => String)
  publishAt?: string;

  @IsOptional()
  @IsDateString()
  @Type(() => String)
  expiresAt?: string;
}
