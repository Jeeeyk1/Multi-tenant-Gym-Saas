import { Matches } from 'class-validator';
import { ISO_MONTH_PATTERN } from '../../../../common/time/local-date';

export class CalendarMonthQueryDto {
  /** YYYY-MM in the gym's timezone. */
  @Matches(ISO_MONTH_PATTERN, { message: 'month must be YYYY-MM' })
  declare month: string;
}
