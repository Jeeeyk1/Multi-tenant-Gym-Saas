import { IsOptional, IsString, IsUrl, Length, MaxLength } from 'class-validator';

export class AnalyseMealDto {
  @IsOptional()
  @IsString()
  @Length(1, 500)
  description?: string;

  /** The URL returned by POST .../ai/food-photo. The use case checks it is one of ours. */
  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(2048)
  photoUrl?: string;
}
