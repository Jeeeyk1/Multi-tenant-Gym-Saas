import { IsString, IsNotEmpty, MaxLength } from 'class-validator';
import { TOKEN_MAX_LENGTH } from './field-limits';

export class RefreshTokenDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(TOKEN_MAX_LENGTH)
  refreshToken!: string;
}
