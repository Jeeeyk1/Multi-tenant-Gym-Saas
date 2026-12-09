import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { LibraryExerciseCategory, LibraryMuscle } from '../../../../common/enums';

export class SearchExerciseLibraryDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  search?: string;

  @IsOptional()
  @IsEnum(LibraryMuscle)
  primaryMuscle?: LibraryMuscle;

  @IsOptional()
  @IsEnum(LibraryExerciseCategory)
  category?: LibraryExerciseCategory;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 30;
}
