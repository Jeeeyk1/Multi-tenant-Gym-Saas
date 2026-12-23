import axios from 'axios';

/** The API's messages for a refused password (apps/api/.../password-rules.ts); the only DTO text safe to show. */
const PASSWORD_MESSAGES = [
  'This password is too common. Choose one that is harder to guess.',
  'This password is too long. Use fewer characters, or fewer accented letters and emoji.',
];

const PASSWORD_RULES = 'Choose a password of 8 to 72 characters that is not a common one.';

/**
 * What to show when setting a password from an emailed link fails. A refused password (400 VALIDATION_FAILED) is
 * about the password, never the link; an unknown, used or expired link is 401 TOKEN_INVALID (or 404).
 */
export function passwordLinkError(err: unknown, invalidLink: string, fallback: string): string {
  if (!axios.isAxiosError(err)) return 'Could not reach the server. Try again shortly.';
  if (!err.response) return "Couldn't reach the server. Check your connection and try again.";
  const body = err.response.data as { code?: string; message?: string | string[] } | undefined;
  const status = err.response.status;
  if (status === 400) {
    const text = Array.isArray(body?.message) ? body.message.join(' ') : (body?.message ?? '');
    return PASSWORD_MESSAGES.find((m) => text.includes(m)) ?? PASSWORD_RULES;
  }
  if (status === 401 || status === 404 || body?.code === 'TOKEN_INVALID') return invalidLink;
  return fallback;
}
