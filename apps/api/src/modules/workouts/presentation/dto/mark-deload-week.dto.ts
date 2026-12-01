import { IsEnum } from 'class-validator';
import { DeloadWeekChoice } from '../../../../common/enums';

export class MarkDeloadWeekDto {
  @IsEnum(DeloadWeekChoice)
  declare week: DeloadWeekChoice;
}
