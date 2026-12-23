import { IsHexadecimal, IsOptional, IsString, Length, MaxLength, MinLength } from 'class-validator';
import {
  IsNotCommonPassword,
  IsWithinPasswordBytes,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '../../../identity/presentation/dto/password-rules';

/** The token from the emailed invitation link (64 hex characters). */
export class StaffInvitationTokenDto {
  @IsString()
  @IsHexadecimal()
  @Length(64, 64)
  token!: string;
}

export class AcceptStaffInvitationDto extends StaffInvitationTokenDto {
  /** Required only when the invited email has no account yet, or one that never set a password. */
  @IsOptional()
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @MaxLength(PASSWORD_MAX_LENGTH)
  @IsWithinPasswordBytes()
  @IsNotCommonPassword()
  password?: string;
}
