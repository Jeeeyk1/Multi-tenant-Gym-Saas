import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  ArrayMaxSize,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { SCHEDULE_TIME_PATTERN } from '../../domain/schedule-time';

const TIME_MESSAGE = '$property must be a 24-hour time as HH:MM';

class ScheduleItemDto {
  /** 0 = Sunday, 1 = Monday, ..., 6 = Saturday */
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek!: number;

  @IsOptional()
  @IsString()
  @Matches(SCHEDULE_TIME_PATTERN, { message: TIME_MESSAGE })
  openTime?: string | null;

  @IsOptional()
  @IsString()
  @Matches(SCHEDULE_TIME_PATTERN, { message: TIME_MESSAGE })
  closeTime?: string | null;

  @IsBoolean()
  isClosed!: boolean;
}

export class UpdateGymSchedulesDto {
  @IsArray()
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => ScheduleItemDto)
  schedules!: ScheduleItemDto[];
}
