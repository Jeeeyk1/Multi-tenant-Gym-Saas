import { Transform } from 'class-transformer';
import { IsISO8601, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { ISO_DATE_PATTERN } from '../../../../common/time/local-date';

/** Limits shared by logging and editing a meal. */
export const FOOD_LOG_LIMITS = {
  descriptionMaxLength: 500,
  maxCalories: 10000,
  macroDecimals: 1,
} as const;

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Calories and macros: optional on both create and edit. */
class FoodLogNutrientsDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(FOOD_LOG_LIMITS.maxCalories)
  calories?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: FOOD_LOG_LIMITS.macroDecimals })
  @Min(0)
  proteinG?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: FOOD_LOG_LIMITS.macroDecimals })
  @Min(0)
  carbsG?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: FOOD_LOG_LIMITS.macroDecimals })
  @Min(0)
  fatG?: number;
}

export class LogFoodDto extends FoodLogNutrientsDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(FOOD_LOG_LIMITS.descriptionMaxLength)
  description!: string;

  /** YYYY-MM-DD in the gym's timezone, to add a meal to an earlier day. Omit for now. */
  @IsOptional()
  @Matches(ISO_DATE_PATTERN, { message: 'date must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  date?: string;
}

/** Only what's sent changes. The day a meal belongs to can't be changed. */
export class UpdateFoodLogDto extends FoodLogNutrientsDto {
  // Not @IsOptional: that would let `null` through to a NOT NULL column. Omit the field to leave it as is.
  @ValidateIf((o: UpdateFoodLogDto) => o.description !== undefined)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(FOOD_LOG_LIMITS.descriptionMaxLength)
  description?: string;
}
