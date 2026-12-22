import { IsString, IsOptional, IsUrl, IsEmail, IsHexColor, MaxLength } from 'class-validator';
import { NormalizeEmail } from '../../../../common/dto/normalize-email';

/** The gym_profile URL columns are varchar(500). */
const URL_MAX_LENGTH = 500;

export class UpdateGymProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsUrl()
  @MaxLength(URL_MAX_LENGTH)
  logoUrl?: string;

  @IsOptional()
  @IsUrl()
  @MaxLength(URL_MAX_LENGTH)
  coverPhotoUrl?: string;

  @IsOptional()
  @NormalizeEmail()
  @IsEmail()
  @MaxLength(255)
  contactEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  contactPhone?: string;

  @IsOptional()
  @IsUrl()
  @MaxLength(URL_MAX_LENGTH)
  facebookUrl?: string;

  @IsOptional()
  @IsUrl()
  @MaxLength(URL_MAX_LENGTH)
  instagramUrl?: string;

  @IsOptional()
  @IsHexColor()
  primaryColor?: string;

  @IsOptional()
  @IsHexColor()
  secondaryColor?: string;

  @IsOptional()
  @IsHexColor()
  accentColor?: string;
}
