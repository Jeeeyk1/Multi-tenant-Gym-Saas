import { UnauthorizedError } from '../../../../common/errors';

/**
 * Thrown when a refresh token was rotated a moment ago by another request of the same client (a race, inside the
 * reuse grace window). Refused like an invalid token, but the client may retry with the newer token it now holds
 * instead of signing out.
 */
export class TokenSupersededError extends UnauthorizedError {
  constructor() {
    super('Token was just replaced; retry with the newer one', 'TOKEN_SUPERSEDED');
  }
}
