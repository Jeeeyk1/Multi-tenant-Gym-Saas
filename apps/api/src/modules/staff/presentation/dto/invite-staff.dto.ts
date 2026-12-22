import { IsEmail, IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { StaffRole } from '../../../../common/enums';
import { NormalizeEmail } from '../../../../common/dto/normalize-email';
import { IsPhoneNumber } from '../../../../common/dto/phone-number';

export class InviteStaffDto {
  @NormalizeEmail()
  @IsEmail()
  email?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  fullName?: string;

  @IsOptional()
  @IsString()
  @IsPhoneNumber()
  phone?: string;

  /** The role to give right away. Optional, so older clients that assign it afterwards keep working. */
  @IsOptional()
  @IsEnum(StaffRole)
  role?: StaffRole;
}
