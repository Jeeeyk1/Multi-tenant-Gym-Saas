import { IsEmail } from 'class-validator';
import { NormalizeEmail } from '../../../../common/dto/normalize-email';

export class RequestPasswordResetDto {
  @NormalizeEmail()
  @IsEmail()
  email!: string;
}
