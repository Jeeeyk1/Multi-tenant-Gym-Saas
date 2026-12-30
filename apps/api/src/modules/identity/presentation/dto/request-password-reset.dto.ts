import { IsEmail, MaxLength } from 'class-validator';
import { EMAIL_MAX_LENGTH } from '../../../../common/dto/email-shape';
import { NormalizeEmail } from '../../../../common/dto/normalize-email';

export class RequestPasswordResetDto {
  @NormalizeEmail()
  @MaxLength(EMAIL_MAX_LENGTH)
  @IsEmail()
  email!: string;
}
