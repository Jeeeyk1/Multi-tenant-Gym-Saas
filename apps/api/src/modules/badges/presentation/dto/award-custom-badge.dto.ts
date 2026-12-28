import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class AwardCustomBadgeDto {
  // 'loose' (any 8-4-4-4-12 hex id): the dev seed's member ids have no version digit, which @IsUUID('loose') refuses.
  @IsUUID('loose')
  declare memberId: string;

  @IsUUID('loose')
  declare customBadgeId: string;

  @IsString()
  @IsOptional()
  @MaxLength(2048)
  proofUrl?: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  proofNotes?: string;
}
