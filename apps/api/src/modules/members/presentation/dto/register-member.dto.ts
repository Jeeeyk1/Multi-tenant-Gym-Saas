import { IsDateString, IsEmail, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { NormalizeEmail } from '../../../../common/dto/normalize-email';

export class RegisterMemberDto {
  @NormalizeEmail()
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  fullName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @IsUUID('loose')
  planId?: string;

  /**
   * Required when planId is not provided.
   * Format: YYYY-MM-DD
   */
  @IsOptional()
  @IsDateString()
  expiryDate?: string;
}
