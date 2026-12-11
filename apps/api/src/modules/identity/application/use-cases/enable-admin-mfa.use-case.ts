import { Injectable, Logger } from '@nestjs/common';
import { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import { LoginLockoutService } from '../services/login-lockout.service';
import { AdminMfaChallengeService } from '../services/admin-mfa-challenge.service';
import { LoginType } from '../../../../common/enums';
import { hashToken } from '../../../../common/auth/token-hash';
import { generateBackupCodes, normaliseBackupCode } from '../../domain/backup-codes';
import { MfaAlreadyEnabledError, MfaSetupRequiredError } from '../../domain/errors/mfa-state.error';
import { InvalidMfaCodeError } from '../../domain/errors/invalid-mfa-code.error';

export interface EnableAdminMfaResult {
  accessToken: string;
  /** Shown once. Only their hashes are stored. */
  backupCodes: string[];
}

/** Confirms the first code from the app, turns MFA on, and signs the admin in. */
@Injectable()
export class EnableAdminMfaUseCase {
  private readonly logger = new Logger(EnableAdminMfaUseCase.name);

  constructor(
    private readonly challenge: AdminMfaChallengeService,
    private readonly repo: IdentityRepository,
    private readonly lockout: LoginLockoutService,
  ) {}

  async execute(mfaToken: string, code: string, clientIp: string): Promise<EnableAdminMfaResult> {
    const admin = await this.challenge.resolve(mfaToken);
    if (admin.mfaEnabledAt) throw new MfaAlreadyEnabledError();
    if (!admin.mfaSecretEncrypted) throw new MfaSetupRequiredError();

    return this.lockout.run(LoginType.ADMIN, admin.email, clientIp, async () => {
      const step = this.challenge.acceptTotp(admin, code);
      const backupCodes = generateBackupCodes();
      const hashes = backupCodes.map((c) => hashToken(normaliseBackupCode(c)));

      const enabled = await this.repo.enableAdminMfa(admin.id, step, hashes);
      if (!enabled) throw new InvalidMfaCodeError();

      this.logger.log(`Authenticator enabled for admin ${admin.id}`);
      return { accessToken: this.challenge.issueAccessToken(admin), backupCodes };
    });
  }
}
