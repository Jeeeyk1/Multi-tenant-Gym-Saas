import { UnauthorizedError } from '../../../../common/errors';

/** The 5-minute step after the admin password expired or is not valid: sign in again. */
export class MfaTokenInvalidError extends UnauthorizedError {
  constructor() {
    super('Your sign-in step has expired. Sign in again.', 'MFA_TOKEN_INVALID');
  }
}
