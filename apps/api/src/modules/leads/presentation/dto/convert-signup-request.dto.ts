import { IsUUID } from 'class-validator';

export class ConvertSignupRequestDto {
  @IsUUID('loose')
  declare gymId: string;
}
