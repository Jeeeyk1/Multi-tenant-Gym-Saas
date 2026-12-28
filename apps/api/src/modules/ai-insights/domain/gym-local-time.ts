import { localDate, localTime } from '../../../common/time/local-date';

/**
 * How every assistant tool result carries a moment in time: the gym's own calendar date and wall-clock time, never a
 * UTC timestamp. The model reads and repeats these as they are, so it can't report 16:10 UTC as the check-in time
 * of a member who came in at 00:10 Manila (BUG-0213). Calendar-only values (trend periods, `date`) stay YYYY-MM-DD.
 */
export interface GymLocalTime {
  /** YYYY-MM-DD in the gym's zone. */
  date: string;
  /** HH:MM, 24-hour, in the gym's zone. */
  time: string;
  /** The gym's IANA zone, e.g. "Asia/Manila". */
  timeZone: string;
}

export function toGymLocalTime(instant: Date, timeZone: string): GymLocalTime {
  return { date: localDate(instant, timeZone), time: localTime(instant, timeZone), timeZone };
}
