import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { MemberStatus } from '../../../../common/enums';

/** Statuses staff can filter by. DELETED members are never listed. */
export const LISTABLE_MEMBER_STATUSES = [MemberStatus.ACTIVE, MemberStatus.EXPIRED, MemberStatus.SUSPENDED];

export class ListMembersQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  /** Name (everyone), membership number and email (members.details only). Blank means no filter. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsIn(LISTABLE_MEMBER_STATUSES)
  status?: MemberStatus;

  /** Only active members whose membership ends in the next N days (gym's local dates, today included). members.details only. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(60)
  expiringWithinDays?: number;
}
