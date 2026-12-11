import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsUUID } from 'class-validator';
import { MAX_EXERCISES_PER_WORKOUT } from '../../domain/workout-limits';

export class LastSetsQueryDto {
  /** Comma-separated exercise library ids. */
  @Transform(({ value }) => (typeof value === 'string' ? value.split(',').map((id) => id.trim()).filter(Boolean) : value))
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_EXERCISES_PER_WORKOUT)
  @IsUUID('loose', { each: true })
  declare exerciseIds: string[];
}
