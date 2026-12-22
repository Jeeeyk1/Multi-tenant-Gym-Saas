import { IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { Transform, Type } from 'class-transformer';

export class CheckinHistoryQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number;

  /** Member name (everyone) or membership number (members.details only). Blank means no filter. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsString()
  @MaxLength(100)
  search?: string;

  /** Only check-ins from the last N local days, today included (1 = today). Omit for all time. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(366)
  days?: number;

  /** Only this member's visits (member detail). A member of another gym matches nothing. */
  @IsOptional()
  // 'loose', as on check-in: the dev seed's member ids have no version digit.
  @IsUUID('loose')
  memberId?: string;
}
