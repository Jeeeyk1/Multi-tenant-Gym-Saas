import { IsEmail, IsString, IsNotEmpty, MaxLength, MinLength } from 'class-validator';
import { EMAIL_MAX_LENGTH } from '../../../../common/dto/email-shape';
import { ORG_SLUG_MAX_LENGTH, LOGIN_PASSWORD_MAX_LENGTH } from './field-limits';
import { NormalizeEmail } from '../../../../common/dto/normalize-email';

export class OrgLoginDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(ORG_SLUG_MAX_LENGTH)
  orgSlug!: string;

  @NormalizeEmail()
  @MaxLength(EMAIL_MAX_LENGTH)
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(LOGIN_PASSWORD_MAX_LENGTH)
  password!: string;
}
