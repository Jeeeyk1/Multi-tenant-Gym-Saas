import { IsString, IsNotEmpty, IsOptional } from 'class-validator';
import { IsTimeZone } from '../../../../common/time/time-zone';

export class CreateGymDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsTimeZone()
  timezone?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  country?: string;
}
