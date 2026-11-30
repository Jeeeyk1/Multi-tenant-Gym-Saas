// Mirrors FOOD_LOG_EDIT_WINDOW_DAYS in apps/api/src/modules/ai/domain/food-log-window.ts, for the UI only: the day
// navigator stops there and older meals show as read-only. The API enforces the window.
/** Meals can be added, edited or deleted for today and this many days before it. */
export const FOOD_LOG_EDIT_WINDOW_DAYS = 30;
