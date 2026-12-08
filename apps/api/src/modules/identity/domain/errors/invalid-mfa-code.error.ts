import { UnauthorizedError } from '../../../../common/errors';

/** Wrong, expired or already used authenticator / backup code. Counts toward the sign-in lockout. */
export class InvalidMfaCodeError extends UnauthorizedError {
  constructor() {
    super('That code is not valid. Check your authenticator app and try again.', 'MFA_CODE_INVALID');
  }
}
