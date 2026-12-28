import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { EMAIL_MAX_LENGTH } from '../../../../common/dto/email-shape';
import { LOGIN_PASSWORD_MAX_LENGTH } from './field-limits';
import { NormalizeEmail } from '../../../../common/dto/normalize-email';

export class AdminLoginDto {
  @NormalizeEmail()
  @MaxLength(EMAIL_MAX_LENGTH)
  @IsEmail()
  declare email: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(LOGIN_PASSWORD_MAX_LENGTH)
  declare password: string;
}
