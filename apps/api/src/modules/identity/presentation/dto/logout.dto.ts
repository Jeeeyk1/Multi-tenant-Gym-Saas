import { IsOptional, IsString, Length } from 'class-validator';
import { RefreshTokenDto } from './refresh-token.dto';

/** The same cap as registering a device token. */
const PUSH_TOKEN_MAX_LENGTH = 512;

export class LogoutDto extends RefreshTokenDto {
  /** This device's push token, deleted with the session so a signed-out phone gets no more pushes. */
  @IsOptional()
  @IsString()
  @Length(1, PUSH_TOKEN_MAX_LENGTH)
  pushToken?: string;
}
