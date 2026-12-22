import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsInt, IsUUID, Max, Min, ValidateNested } from 'class-validator';

export class LeaderboardConfigItemDto {
  @IsUUID('loose')
  exerciseId!: string;

  @IsBoolean()
  isActive!: boolean;

  @IsInt()
  @Min(0)
  @Max(10_000)
  displayOrder!: number;
}

/** The whole config: lifts left out are switched off. */
export class UpdateLeaderboardConfigDto {
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => LeaderboardConfigItemDto)
  exercises!: LeaderboardConfigItemDto[];
}
