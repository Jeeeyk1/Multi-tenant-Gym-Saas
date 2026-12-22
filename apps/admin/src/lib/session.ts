/**
 * Where the console sends an admin whose token the API refused (401), e.g. after JWT_ADMIN_SECRET is
 * rotated. The cookie still looks valid, so the sign-in page shows the form instead of going to /dashboard.
 */
export const SESSION_ENDED_PATH = '/login?session=ended';
