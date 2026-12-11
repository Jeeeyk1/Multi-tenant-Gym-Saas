import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { MAX_EXERCISES_PER_WORKOUT, MAX_SETS_PER_EXERCISE } from '../../domain/workout-limits';

export class RoutineExerciseDto {
  @IsUUID('loose')
  declare exerciseId: string;

  /** Rest between sets; defaults to 90 seconds. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(600)
  restSeconds?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_SETS_PER_EXERCISE)
  targetSets?: number;
}

export class SaveWorkoutRoutineDto {
  @IsString()
  @MaxLength(80)
  declare name: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_EXERCISES_PER_WORKOUT)
  @ValidateNested({ each: true })
  @Type(() => RoutineExerciseDto)
  declare exercises: RoutineExerciseDto[];
}
