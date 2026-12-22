import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { SignupRequestStatus } from '../../../../common/enums';
import { TrimString } from '../../../../common/dto/trim-string';

export class UpdateSignupRequestStatusDto {
  @IsIn([SignupRequestStatus.CONTACTED, SignupRequestStatus.REJECTED])
  declare status: SignupRequestStatus.CONTACTED | SignupRequestStatus.REJECTED;

  @IsOptional()
  @TrimString()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
