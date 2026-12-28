import { addDays, localDate, localTime, weekdayOf } from '../../../../common/time/local-date';

/**
 * The gym's current date and time for the model, sent at the start of the user's latest message on every question
 * (not in the system prompt, which stays the same byte for byte so the tools + system prefix can be cached).
 * Built only from the server clock and `gyms.timezone`, which `isValidTimeZone` has checked, so nothing in it comes
 * from the user or the model.
 */
export function gymClockNote(now: Date, timeZone: string): string {
  const today = localDate(now, timeZone);
  const yesterday = addDays(today, -1);
  return (
    `[Gym clock, from the server] It is ${localTime(now, timeZone)} on ${weekdayOf(today)} ${today} in the gym's ` +
    `time zone (${timeZone}). Yesterday was ${weekdayOf(yesterday)} ${yesterday}.`
  );
}
