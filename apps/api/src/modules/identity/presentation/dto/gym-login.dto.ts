import { IsEmail, IsString, IsNotEmpty, MinLength } from 'class-validator';
import { NormalizeEmail } from '../../../../common/dto/normalize-email';

export class GymLoginDto {
  @IsString()
  @IsNotEmpty()
  gymCode!: string;

  @NormalizeEmail()

  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(1)
  password!: string;
}
