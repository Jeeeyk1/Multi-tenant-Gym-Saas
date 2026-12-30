import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsString, MaxLength, ValidateNested } from 'class-validator';
import { NormalizeEmail } from '../../../../common/dto/normalize-email';

// Deliberately lenient — the use case re-validates each row and skips bad ones
// instead of failing the whole batch, so we don't enforce email/date format here.
class BulkInviteMemberDto {
  @NormalizeEmail() @IsString() @MaxLength(255) declare email: string;
  @IsString() @MaxLength(255) declare fullName: string;
  @IsString() @MaxLength(32) declare expiryDate: string;
}

export class BulkInviteDto {
  @IsArray()
  @ArrayMaxSize(2000)
  @ValidateNested({ each: true })
  @Type(() => BulkInviteMemberDto)
  declare members: BulkInviteMemberDto[];
}
