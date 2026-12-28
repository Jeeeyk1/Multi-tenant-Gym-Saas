import { IsString, MaxLength, MinLength } from 'class-validator';
import { TOKEN_MAX_LENGTH } from './field-limits';
import { IsNotCommonPassword, IsWithinPasswordBytes, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './password-rules';

export class ResetPasswordDto {
  @IsString()
  @MaxLength(TOKEN_MAX_LENGTH)
  token!: string;

  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @MaxLength(PASSWORD_MAX_LENGTH)
  @IsWithinPasswordBytes()
  @IsNotCommonPassword()
  password!: string;
}
