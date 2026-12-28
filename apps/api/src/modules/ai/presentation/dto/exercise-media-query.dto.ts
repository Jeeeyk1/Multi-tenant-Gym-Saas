import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { TrimString } from '../../../../common/dto/trim-string';

export class ExerciseMediaQueryDto {
  /** The exercise name, as in ExerciseInstructionsDto. */
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;
}
