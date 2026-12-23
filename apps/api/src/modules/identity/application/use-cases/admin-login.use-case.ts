import { Injectable } from '@nestjs/common';
import { InvalidCredentialsError } from '../../domain/errors/invalid-credentials.error';
import { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import { LoginLockoutService } from '../services/login-lockout.service';
import { LoginType } from '../../../../common/enums';
import { AccessTokenService } from '../../../../common/auth/access-token.service';
import { passwordMatches } from '../../domain/password-check';

/**
 * The password step. No admin token yet: the admin continues with an authenticator code
 * (`mfaRequired`) or, on their first sign-in, sets one up (`mfaSetupRequired`).
 * `mfaToken` lasts 5 minutes and only the /auth/admin/mfa/* routes accept it.
 */
export type AdminLoginResult =
  | { mfaRequired: true; mfaToken: string }
  | { mfaSetupRequired: true; mfaToken: string };

@Injectable()
export class AdminLoginUseCase {
  constructor(
    private readonly repo: IdentityRepository,
    private readonly tokens: AccessTokenService,
    private readonly lockout: LoginLockoutService,
  ) {}

  async execute(email: string, password: string, clientIp: string): Promise<AdminLoginResult> {
    // A correct password doesn't clear the failure count; finishing the code step does.
    return this.lockout.run(LoginType.ADMIN, email, clientIp, () => this.attempt(email, password), { clearOnSuccess: false });
  }

  private async attempt(email: string, password: string): Promise<AdminLoginResult> {
    const admin = await this.repo.findSystemAdminByEmail(email);
    const valid = await passwordMatches(password, admin?.passwordHash);
    // A deactivated admin gets the same answer as a wrong password.
    if (!admin || !valid || !admin.isActive) throw new InvalidCredentialsError();

    const mfaToken = this.tokens.signAdminMfa(admin.id, admin.sessionVersion);
    return admin.mfaEnabledAt ? { mfaRequired: true, mfaToken } : { mfaSetupRequired: true, mfaToken };
  }
}
