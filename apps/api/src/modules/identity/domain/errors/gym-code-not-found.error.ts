import { NotFoundError } from '../../../../common/errors';

/**
 * The code given to gym sign-in isn't a gym's code (unknown, or an organisation's slug).
 * POST /auth/resolve-code already answers this publicly, so saying it reveals nothing about the account,
 * and it isn't a wrong password: it doesn't count toward the sign-in lockout.
 */
export class GymCodeNotFoundError extends NotFoundError {
  constructor() {
    super('Gym code not found', 'GYM_CODE_NOT_FOUND');
  }
}
