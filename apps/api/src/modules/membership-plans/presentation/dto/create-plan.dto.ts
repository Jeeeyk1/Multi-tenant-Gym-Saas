import { IsString, IsNotEmpty, IsOptional, IsNumber, IsPositive, IsInt, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';
import {
  MAX_PLAN_DURATION_DAYS,
  MAX_PLAN_PRICE,
  PLAN_DESCRIPTION_MAX_LENGTH,
  PLAN_NAME_MAX_LENGTH,
  PLAN_TYPE_MAX_LENGTH,
} from '../../domain/plan-limits';

export class CreatePlanDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(PLAN_NAME_MAX_LENGTH)
  name!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(PLAN_TYPE_MAX_LENGTH)
  type!: string;

  @IsOptional()
  @IsString()
  @MaxLength(PLAN_DESCRIPTION_MAX_LENGTH)
  description?: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(MAX_PLAN_PRICE)
  price!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PLAN_DURATION_DAYS)
  durationDays!: number;
}
