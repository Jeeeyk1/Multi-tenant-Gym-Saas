import { IsString, IsNotEmpty, MaxLength } from 'class-validator';
import { LOGIN_CODE_MAX_LENGTH } from './field-limits';

export class ResolveCodeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(LOGIN_CODE_MAX_LENGTH)
  code!: string;
}
