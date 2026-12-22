import { IsEnum, IsOptional } from 'class-validator';
import { PageQueryDto } from '../../../../common/dto/pagination-query.dto';
import { RenewalDueRange } from '../../../../common/enums';

export class RenewalsDueQueryDto extends PageQueryDto {
  /** Defaults to ALL: expiring in the next 14 days or expired in the last 30. */
  @IsOptional()
  @IsEnum(RenewalDueRange)
  range?: RenewalDueRange;
}
