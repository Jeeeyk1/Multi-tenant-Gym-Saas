import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  MAX_PLAN_DURATION_DAYS,
  MAX_PLAN_PRICE,
  PLAN_DESCRIPTION_MAX_LENGTH,
  PLAN_NAME_MAX_LENGTH,
} from '../../domain/plan-limits';
import { PlanType } from '../../../../common/enums';

export class UpdatePlanDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(PLAN_NAME_MAX_LENGTH)
  name?: string;

  // Any other type would fail the table's check constraint as a 500.
  @IsOptional()
  @IsEnum(PlanType)
  type?: PlanType;

  @IsOptional()
  @IsString()
  @MaxLength(PLAN_DESCRIPTION_MAX_LENGTH)
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(MAX_PLAN_PRICE)
  price?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PLAN_DURATION_DAYS)
  durationDays?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
