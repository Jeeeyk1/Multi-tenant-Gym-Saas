// Mirrors FOOD_LOG_EDIT_WINDOW_DAYS in apps/api/src/modules/ai/domain/food-log-window.ts, for the UI only: the day
// navigator stops there and older meals show as read-only. The API enforces the window.
/** Meals can be added, edited or deleted for today and this many days before it. */
export const FOOD_LOG_EDIT_WINDOW_DAYS = 30;

// Mirror the API's food-log limits (macros take one decimal), so an over-limit number is caught before it's sent.
export const MAX_MEAL_CALORIES = 10000;
export const MAX_MEAL_MACRO_G = 9999.9;
