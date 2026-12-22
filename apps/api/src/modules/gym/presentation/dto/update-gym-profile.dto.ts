import { IsString, IsOptional, IsUrl, IsEmail, IsHexColor, MaxLength, ValidateIf } from 'class-validator';
import { NormalizeEmail } from '../../../../common/dto/normalize-email';
import { IsPhoneNumber } from '../../../../common/dto/phone-number';

/** Links are shown and opened by the apps, so only http(s) with an explicit scheme. */
const WEB_URL = { protocols: ['http', 'https'], require_protocol: true };

/** The gym_profile URL columns are varchar(500). */
const URL_MAX_LENGTH = 500;

/** The colours are NOT NULL columns: they can be changed but not cleared, so null is refused (not skipped). */
const unlessMissing = ValidateIf((_, value: unknown) => value !== undefined);

/**
 * PATCH semantics: a missing field is left as it is. The text fields also take null, which clears them (a gym
 * removing its phone or a social link); `@IsOptional()` skips validation for null.
 */
export class UpdateGymProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsOptional()
  @IsUrl(WEB_URL)
  @MaxLength(URL_MAX_LENGTH)
  logoUrl?: string | null;

  @IsOptional()
  @IsUrl(WEB_URL)
  @MaxLength(URL_MAX_LENGTH)
  coverPhotoUrl?: string | null;

  @IsOptional()
  @NormalizeEmail()
  @IsEmail()
  @MaxLength(255)
  contactEmail?: string | null;

  @IsOptional()
  @IsString()
  @IsPhoneNumber()
  contactPhone?: string | null;

  @IsOptional()
  @IsUrl(WEB_URL)
  @MaxLength(URL_MAX_LENGTH)
  facebookUrl?: string | null;

  @IsOptional()
  @IsUrl(WEB_URL)
  @MaxLength(URL_MAX_LENGTH)
  instagramUrl?: string | null;

  @unlessMissing
  @IsHexColor()
  primaryColor?: string;

  @unlessMissing
  @IsHexColor()
  secondaryColor?: string;

  @unlessMissing
  @IsHexColor()
  accentColor?: string;
}
