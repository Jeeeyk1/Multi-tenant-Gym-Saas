import { IsNumber, IsOptional, IsPositive, IsString, IsUUID, Max, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';

/** Largest amount one renewal can record. Well above any membership price. */
export const MAX_RENEWAL_AMOUNT = 10_000_000;

export class RenewMembershipDto {
  @IsOptional()
  @IsUUID('loose')
  planId?: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(MAX_RENEWAL_AMOUNT)
  amountPaid!: number;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  paymentMethod?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
