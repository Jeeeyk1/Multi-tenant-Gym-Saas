import { AuthErrorCode } from '../constants/enums';

const BAD_REQUEST = 400;
const NOT_FOUND = 404;
const TOO_MANY_REQUESTS = 429;

const OFFLINE = "Couldn't reach the server. Check your connection and try again.";
const TOO_MANY = 'Too many attempts. Wait a few minutes and try again.';

type AuthError = { code?: string; statusCode?: number } | null | undefined;

/** No status means the request never got an answer: offline or timed out. */
function generic(e: AuthError, fallback: string): string {
  if (e?.statusCode === undefined) return OFFLINE;
  if (e.statusCode === TOO_MANY_REQUESTS) return TOO_MANY;
  return fallback;
}

/** What to tell someone when the gym code on the first screen can't be looked up. */
export function gymCodeErrorMessage(err: unknown): string {
  const e = err as AuthError;
  if (e?.statusCode === NOT_FOUND) return "We couldn't find that gym code. Check it with your gym and try again.";
  return generic(e, 'Something went wrong. Please try again.');
}

/** What to tell someone when gym sign-in fails. */
export function signInErrorMessage(err: unknown): string {
  const e = err as AuthError;
  switch (e?.code) {
    case AuthErrorCode.INVALID_CREDENTIALS:
      return 'Wrong email or password. Please try again.';
    case AuthErrorCode.MEMBERSHIP_SUSPENDED:
      return 'Your account has been suspended. Contact your gym.';
    case AuthErrorCode.GYM_CODE_NOT_FOUND:
      return "We couldn't find your gym. Tap Change code and enter your gym code again.";
    default:
      return generic(e, 'Sign in failed. Please try again.');
  }
}

/** What to tell someone when setting their password from an activation link fails. */
export function activationErrorMessage(err: unknown): string {
  const e = err as AuthError;
  if (e?.code === AuthErrorCode.TOKEN_INVALID) {
    return 'This activation link has expired or was already used. Ask your gym to send a new one.';
  }
  // The length rules are checked on the screen before sending, so a 400 here is a password the API refuses for
  // another reason: today, one from the common-password list.
  if (e?.statusCode === BAD_REQUEST) {
    return 'That password is too common. Choose one that is harder to guess.';
  }
  return generic(e, "Your account couldn't be activated. Please try again.");
}
