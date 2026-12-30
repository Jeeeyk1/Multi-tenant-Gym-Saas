import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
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
  @IsUUID('loose')
  declare exerciseId: string;

  /** May be empty: exercises with no sets are dropped, so the app can send its exercise list as is. */
  @IsArray()
  @ArrayMaxSize(MAX_SETS_PER_EXERCISE)
  @ValidateNested({ each: true })
  @Type(() => LoggedSetDto)
  declare sets: LoggedSetDto[];
}

export class LogWorkoutSessionDto {
  @IsString()
  @MaxLength(50)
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
  @Max(10_000)
  caloriesBurned?: number;

  @IsOptional()
  @IsInt()
  @Min(30)
  @Max(250)
  avgHeartRate?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsOptional()
  @IsUUID('loose')
  routineId?: string;

  /** Random id the app gives the workout when it starts, so a retried save doesn't create a duplicate. */
  @IsOptional()
  @IsUUID('loose')
  clientSessionId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_EXERCISES_PER_WORKOUT)
  @ValidateNested({ each: true })
  @Type(() => LoggedExerciseDto)
  exercises?: LoggedExerciseDto[];
}
