import { IsEmail, IsString, IsNotEmpty, MinLength } from 'class-validator';
import { NormalizeEmail } from '../../../../common/dto/normalize-email';

export class OrgLoginDto {
  @IsString()
  @IsNotEmpty()
  orgSlug!: string;

  @NormalizeEmail()

  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(1)
  password!: string;
}
