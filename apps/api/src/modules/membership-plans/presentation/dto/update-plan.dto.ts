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
  ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  MAX_PLAN_DURATION_DAYS,
  MAX_PLAN_PRICE,
  PLAN_DESCRIPTION_MAX_LENGTH,
  PLAN_NAME_MAX_LENGTH,
} from '../../domain/plan-limits';
import { PlanType } from '../../../../common/enums';

/**
 * Validated whenever the field is sent, null included: these columns are NOT NULL, so `@IsOptional` (which lets null
 * through) would reach the database as a 500. Leaving a field out still leaves it unchanged.
 */
const whenSent = (_: object, value: unknown) => value !== undefined;

export class UpdatePlanDto {
  @ValidateIf(whenSent)
  @IsString()
  @IsNotEmpty()
  @MaxLength(PLAN_NAME_MAX_LENGTH)
  name?: string;

  // Any other type would fail the table's check constraint as a 500.
  @ValidateIf(whenSent)
  @IsEnum(PlanType)
  type?: PlanType;

  @IsOptional()
  @IsString()
  @MaxLength(PLAN_DESCRIPTION_MAX_LENGTH)
  description?: string;

  @ValidateIf(whenSent)
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(MAX_PLAN_PRICE)
  price?: number;

  @ValidateIf(whenSent)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PLAN_DURATION_DAYS)
  durationDays?: number;

  @ValidateIf(whenSent)
  @IsBoolean()
  isActive?: boolean;
}
