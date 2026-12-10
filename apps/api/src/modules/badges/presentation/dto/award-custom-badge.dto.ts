import { IsOptional, IsString, IsUUID } from 'class-validator';

export class AwardCustomBadgeDto {
  // 'loose' (any 8-4-4-4-12 hex id): the dev seed's member ids have no version digit, which @IsUUID() refuses.
  @IsUUID('loose')
  declare memberId: string;

  @IsUUID()
  declare customBadgeId: string;

  @IsString()
  @IsOptional()
  proofUrl?: string;

  @IsString()
  @IsOptional()
  proofNotes?: string;
}
