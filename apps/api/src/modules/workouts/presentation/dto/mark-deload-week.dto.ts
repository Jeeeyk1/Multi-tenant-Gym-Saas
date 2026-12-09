import { IsISO8601, Matches } from 'class-validator';
import { ISO_DATE_PATTERN } from '../../../../common/time/local-date';

export class MarkDeloadWeekDto {
  /**
   * The Monday (YYYY-MM-DD) of the week shown to the member, so a screen left open over Sunday night can't mark a
   * different week than it showed. Must be this week or last week.
   */
  @Matches(ISO_DATE_PATTERN, { message: 'weekStart must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  declare weekStart: string;
}
