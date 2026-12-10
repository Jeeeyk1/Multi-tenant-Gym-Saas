/** Local calendar-day key, e.g. "2026-11-27". Works across daylight-saving changes, unlike 24-hour maths. */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** True when the timestamp falls on today's local date. */
export function isToday(iso: string, now: Date = new Date()): boolean {
  return dayKey(new Date(iso)) === dayKey(now);
}
