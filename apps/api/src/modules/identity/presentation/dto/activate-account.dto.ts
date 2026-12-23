import { IsString, IsNotEmpty, MaxLength, MinLength } from 'class-validator';
import { IsNotCommonPassword, IsWithinPasswordBytes, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './password-rules';

export class ActivateAccountDto {
  @IsString()
  @IsNotEmpty()
  token!: string;

  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @MaxLength(PASSWORD_MAX_LENGTH)
  @IsWithinPasswordBytes()
  @IsNotCommonPassword()
  password!: string;
}
