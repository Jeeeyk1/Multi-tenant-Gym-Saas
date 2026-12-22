import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { TrimString } from '../../../../common/dto/trim-string';

export class RejectPaymentDto {
  /** Shown to the gym owner. Trimmed, so a reason of only spaces is refused. */
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  declare reason: string;
}
