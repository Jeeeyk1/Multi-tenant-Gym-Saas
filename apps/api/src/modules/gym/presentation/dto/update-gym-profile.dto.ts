import { IsString, IsOptional, IsUrl, IsEmail, IsHexColor, MaxLength } from 'class-validator';
import { NormalizeEmail } from '../../../../common/dto/normalize-email';
import { IsPhoneNumber } from '../../../../common/dto/phone-number';

/** Links are shown and opened by the apps, so only http(s) with an explicit scheme. */
const WEB_URL = { protocols: ['http', 'https'], require_protocol: true };

/** The gym_profile URL columns are varchar(500). */
const URL_MAX_LENGTH = 500;

export class UpdateGymProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsUrl(WEB_URL)
  @MaxLength(URL_MAX_LENGTH)
  logoUrl?: string;

  @IsOptional()
  @IsUrl(WEB_URL)
  @MaxLength(URL_MAX_LENGTH)
  coverPhotoUrl?: string;

  @IsOptional()
  @NormalizeEmail()
  @IsEmail()
  @MaxLength(255)
  contactEmail?: string;

  @IsOptional()
  @IsString()
  @IsPhoneNumber()
  contactPhone?: string;

  @IsOptional()
  @IsUrl(WEB_URL)
  @MaxLength(URL_MAX_LENGTH)
  facebookUrl?: string;

  @IsOptional()
  @IsUrl(WEB_URL)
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
