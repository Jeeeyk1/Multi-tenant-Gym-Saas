import { IsISO8601, IsInt, IsNumber, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';
import { ISO_DATE_PATTERN } from '../../../../common/time/local-date';

export class LogFoodDto {
  @IsString()
  @Length(1, 500)
  description!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  calories?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  proteinG?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  carbsG?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  fatG?: number;

  /** YYYY-MM-DD in the gym's timezone, to add a meal to an earlier day. Omit for now. */
  @IsOptional()
  @Matches(ISO_DATE_PATTERN, { message: 'date must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  date?: string;
}

/** Every field optional: only what's sent changes. The day a meal belongs to can't be changed. */
export class UpdateFoodLogDto {
  @IsOptional()
  @IsString()
  @Length(1, 500)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  calories?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  proteinG?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  carbsG?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  fatG?: number;
}
