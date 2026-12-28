import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

const VALID_METHODS = ['MANUAL_STAFF', 'QR_STAFF_SCAN', 'QR_SELF_SCAN', 'APP_SELF_CHECKIN'] as const;

export class CheckInDto {
  @IsIn(VALID_METHODS)
  method!: string;

  @IsOptional()
  // 'loose' (any 8-4-4-4-12 hex id): the dev seed's member ids have no version digit, which @IsUUID('loose') refuses.
  @IsUUID('loose')
  memberId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  qrCodeToken?: string;
}
