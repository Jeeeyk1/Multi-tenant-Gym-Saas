import { Injectable } from '@nestjs/common';
import { AccessTokenService } from '../../../../common/auth/access-token.service';
import type { SystemAdminAuthUser } from '../../../../common/types/auth.types';
import { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import { MfaSecretCipher } from '../../infrastructure/mfa/mfa-secret-cipher';
import { TotpAdapter } from '../../infrastructure/mfa/totp.adapter';
import { MfaTokenInvalidError } from '../../domain/errors/mfa-token-invalid.error';
import { InvalidMfaCodeError } from '../../domain/errors/invalid-mfa-code.error';
import { MfaSetupRequiredError } from '../../domain/errors/mfa-state.error';

export interface MfaAdmin {
  id: string;
  email: string;
  mfaSecretEncrypted: string | null;
  mfaEnabledAt: Date | null;
  mfaLastUsedStep: number | null;
  isActive: boolean;
  sessionVersion: number;
}

/** Steps shared by the admin MFA use cases: read the step token, check a code, issue the admin token. */
@Injectable()
export class AdminMfaChallengeService {
  constructor(
    private readonly repo: IdentityRepository,
    private readonly tokens: AccessTokenService,
    private readonly cipher: MfaSecretCipher,
    private readonly totp: TotpAdapter,
  ) {}

  /**
   * The admin the 5-minute step token was issued to. Refused when that admin was removed or
   * deactivated, or their password or authenticator changed, after the password step.
   */
  async resolve(mfaToken: string): Promise<MfaAdmin> {
    let step: { sub: string; sessionVersion: unknown };
    try {
      step = this.tokens.verifyAdminMfa(mfaToken);
    } catch {
      throw new MfaTokenInvalidError();
    }
    const admin = await this.repo.findSystemAdminForMfa(step.sub);
    if (!admin || !admin.isActive || admin.sessionVersion !== step.sessionVersion) throw new MfaTokenInvalidError();
    return admin;
  }

  /** The time step of a valid, not yet used authenticator code; otherwise InvalidMfaCodeError. */
  acceptTotp(admin: MfaAdmin, code: string): number {
    if (!admin.mfaSecretEncrypted) throw new MfaSetupRequiredError();
    const secret = this.cipher.decrypt(admin.mfaSecretEncrypted);
    const step = this.totp.matchStep(secret, code, admin.mfaLastUsedStep);
    if (step === null) throw new InvalidMfaCodeError();
    return step;
  }

  issueAccessToken(admin: MfaAdmin): string {
    const payload: SystemAdminAuthUser = {
      sub: admin.id,
      type: 'system_admin',
      email: admin.email,
      sessionVersion: admin.sessionVersion,
    };
    return this.tokens.signAdmin(payload);
  }
}
