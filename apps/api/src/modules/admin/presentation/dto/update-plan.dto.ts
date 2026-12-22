import { ArrayMaxSize, IsArray, IsBoolean, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { TrimString } from '../../../../common/dto/trim-string';
import {
  SAAS_PLAN_DESCRIPTION_MAX_LENGTH,
  SAAS_PLAN_FEATURE_MAX_LENGTH,
  SAAS_PLAN_MAX_FEATURES,
  SAAS_PLAN_MAX_MEMBER_LIMIT,
  SAAS_PLAN_MAX_PRICE,
  SAAS_PLAN_MAX_SORT_ORDER,
  SAAS_PLAN_NAME_MAX_LENGTH,
} from '../../domain/saas-plan-limits';

/** Same limits as CreatePlanDto, every field optional. */
export class UpdatePlanDto {
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @IsOptional()
  @MaxLength(SAAS_PLAN_NAME_MAX_LENGTH)
  declare name?: string;

  @TrimString()
  @IsString()
  @IsOptional()
  @MaxLength(SAAS_PLAN_DESCRIPTION_MAX_LENGTH)
  declare description?: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsOptional()
  @Min(0)
  @Max(SAAS_PLAN_MAX_PRICE)
  declare priceMonthly?: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsOptional()
  @Min(0)
  @Max(SAAS_PLAN_MAX_PRICE)
  declare priceYearly?: number;

  @IsInt()
  @IsOptional()
  @Min(1)
  @Max(SAAS_PLAN_MAX_MEMBER_LIMIT)
  declare memberLimit?: number;

  @TrimString()
  @IsArray()
  @IsOptional()
  @ArrayMaxSize(SAAS_PLAN_MAX_FEATURES)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(SAAS_PLAN_FEATURE_MAX_LENGTH, { each: true })
  declare features?: string[];

  @IsBoolean()
  @IsOptional()
  declare isPopular?: boolean;

  @IsBoolean()
  @IsOptional()
  declare isActive?: boolean;

  @IsInt()
  @IsOptional()
  @Min(0)
  @Max(SAAS_PLAN_MAX_SORT_ORDER)
  declare sortOrder?: number;
}
