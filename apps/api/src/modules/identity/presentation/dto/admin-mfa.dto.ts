import { IsJWT, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

const SIX_DIGITS = /^\d{6}$/;

export class AdminMfaTokenDto {
  @IsJWT()
  @MaxLength(2048)
  declare mfaToken: string;
}

export class EnableAdminMfaDto extends AdminMfaTokenDto {
  @Matches(SIX_DIGITS, { message: 'code must be 6 digits' })
  declare code: string;
}

/** Exactly one of `code` and `backupCode` (checked in the use case). */
export class VerifyAdminMfaDto extends AdminMfaTokenDto {
  @IsOptional()
  @Matches(SIX_DIGITS, { message: 'code must be 6 digits' })
  code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  backupCode?: string;
}
