import { IsDateString, IsEmail, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';
import { NormalizeEmail } from '../../../../common/dto/normalize-email';

export class RegisterMemberDto {
  @NormalizeEmail()
  @IsEmail()
  email!: string;

  @IsString()
  @IsNotEmpty()
  fullName!: string;

  @IsOptional()
  @IsString()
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
