/** How a day's eating compared with that day's targets (progress calendar, nutrition badges). */
export enum NutritionDayStatus {
  /** Calories within the tolerance and protein at or above its minimum. */
  ON_TARGET  = 'ON_TARGET',
  /** One of the two hit. */
  ALMOST     = 'ALMOST',
  OFF_TARGET = 'OFF_TARGET',
  /** No plan was active that day, so there was nothing to compare with. */
  NO_TARGET  = 'NO_TARGET',
  /** Meals were logged but none has a calorie estimate, so the day can't be judged. */
  INCOMPLETE = 'INCOMPLETE',
}
