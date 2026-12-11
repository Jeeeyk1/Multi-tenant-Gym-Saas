import { IsNotEmpty, IsString, MaxLength, ValidateBy } from 'class-validator';
import { isSingleEmoji } from '../../domain/reaction-rules';

export class ReactToMessageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  @ValidateBy({
    name: 'isSingleEmoji',
    validator: {
      validate: (value: unknown) => typeof value === 'string' && isSingleEmoji(value),
      defaultMessage: () => 'emoji must be a single emoji',
    },
  })
  emoji!: string;
}
