import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { MAX_EXERCISES_PER_WORKOUT, MAX_SETS_PER_EXERCISE } from '../../domain/workout-limits';

/** One set: reps or a duration in seconds (checked in the use case), plus optional weight in kg. */
export class LoggedSetDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  reps?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(36000)
  durationSeconds?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  weightKg?: number;
}

export class LoggedExerciseDto {
  @IsUUID()
  declare exerciseId: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_SETS_PER_EXERCISE)
  @ValidateNested({ each: true })
  @Type(() => LoggedSetDto)
  declare sets: LoggedSetDto[];
}

export class LogWorkoutSessionDto {
  @IsString()
  declare workoutType: string;

  @IsDateString()
  declare startedAt: string;

  @IsDateString()
  declare endedAt: string;

  @IsInt()
  @Min(1)
  @Max(480)
  declare durationMinutes: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  caloriesBurned?: number;

  @IsOptional()
  @IsInt()
  @Min(30)
  @Max(250)
  avgHeartRate?: number;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsUUID()
  routineId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_EXERCISES_PER_WORKOUT)
  @ValidateNested({ each: true })
  @Type(() => LoggedExerciseDto)
  exercises?: LoggedExerciseDto[];
}
