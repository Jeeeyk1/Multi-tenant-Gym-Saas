import { Matches } from 'class-validator';
import { ISO_MONTH_PATTERN } from '../time/local-date';

/** `?month=YYYY-MM` for month views such as the progress calendar. */
export class CalendarMonthQueryDto {
  @Matches(ISO_MONTH_PATTERN, { message: 'month must be YYYY-MM' })
  declare month: string;
}
