import { IsEmail, IsString, IsNotEmpty, MaxLength, MinLength, Matches } from 'class-validator';
import { NormalizeEmail } from '../../../../common/dto/normalize-email';
import { TrimString } from '../../../../common/dto/trim-string';

export class CreateOrganizationDto {
  /** organizations.name is varchar(255). Trimmed, so a name of only spaces is refused. */
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  /**
   * URL-safe slug for org login entry. Lowercase letters, digits, and hyphens only.
   * e.g. "fitlife-ph", "irongyms"
   */
  @IsString()
  @Matches(/^[a-z0-9-]+$/, {
    message: 'slug may only contain lowercase letters, digits, and hyphens',
  })
  @MinLength(3)
  @MaxLength(100)
  slug!: string;

  @NormalizeEmail()
  @IsEmail()
  ownerEmail!: string;

  /** users.full_name is varchar(255). */
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  ownerFullName!: string;
}
