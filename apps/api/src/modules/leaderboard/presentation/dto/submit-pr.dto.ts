import { IsInt, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class SubmitPrDto {
  @IsUUID('loose')
  exerciseId!: string;

  @IsNumber()
  @Min(1)
  @Max(999)
  weightKg!: number;

  @IsInt()
  @Min(1)
  @Max(60)
  reps!: number;

  @IsString()
  @MaxLength(2048)
  photoUrl!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsOptional()
  // 'loose' (any 8-4-4-4-12 hex id): the dev seed's member ids have no version digit, which @IsUUID('loose') refuses.
  @IsUUID('loose')
  memberId?: string;
}
