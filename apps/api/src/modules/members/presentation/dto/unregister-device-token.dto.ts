import { IsString, Length } from 'class-validator';

export class UnregisterDeviceTokenDto {
  @IsString()
  @Length(1, 512)
  token!: string;
}
