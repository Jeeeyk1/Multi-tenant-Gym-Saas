import { ConflictError } from '../../../../common/errors';

/** Setup or enable was called for an admin who already has an authenticator. */
export class MfaAlreadyEnabledError extends ConflictError {
  constructor() {
    super('An authenticator is already set up for this account.', 'MFA_ALREADY_ENABLED');
  }
}

/** Enable or verify was called before setup finished. */
export class MfaSetupRequiredError extends ConflictError {
  constructor() {
    super('Set up your authenticator app first.', 'MFA_SETUP_REQUIRED');
  }
}
