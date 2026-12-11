import { Injectable, Logger } from '@nestjs/common';
import { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import { LoginLockoutService } from '../services/login-lockout.service';
import { AdminMfaChallengeService, type MfaAdmin } from '../services/admin-mfa-challenge.service';
import { LoginType } from '../../../../common/enums';
import { ValidationError } from '../../../../common/errors';
import { hashToken } from '../../../../common/auth/token-hash';
import { normaliseBackupCode } from '../../domain/backup-codes';
import { MfaSetupRequiredError } from '../../domain/errors/mfa-state.error';
import { InvalidMfaCodeError } from '../../domain/errors/invalid-mfa-code.error';

export interface VerifyAdminMfaInput {
  code?: string;
  backupCode?: string;
}

/** Second sign-in step for an enrolled admin: an authenticator code or one backup code. */
@Injectable()
export class VerifyAdminMfaUseCase {
  private readonly logger = new Logger(VerifyAdminMfaUseCase.name);

  constructor(
    private readonly challenge: AdminMfaChallengeService,
    private readonly repo: IdentityRepository,
    private readonly lockout: LoginLockoutService,
  ) {}

  async execute(mfaToken: string, input: VerifyAdminMfaInput, clientIp: string): Promise<{ accessToken: string }> {
    if (Boolean(input.code) === Boolean(input.backupCode)) {
      throw new ValidationError('Send either an authenticator code or a backup code.', 'MFA_CODE_REQUIRED');
    }

    const admin = await this.challenge.resolve(mfaToken);
    if (!admin.mfaEnabledAt) throw new MfaSetupRequiredError();

    return this.lockout.run(LoginType.ADMIN, admin.email, clientIp, async () => {
      if (input.code) await this.useTotp(admin, input.code);
      else await this.useBackupCode(admin, input.backupCode ?? '');
      return { accessToken: this.challenge.issueAccessToken(admin) };
    });
  }

  private async useTotp(admin: MfaAdmin, code: string): Promise<void> {
    const step = this.challenge.acceptTotp(admin, code);
    // Conditional write: the same code sent twice at once succeeds once.
    if (!(await this.repo.recordAdminMfaStep(admin.id, step))) throw new InvalidMfaCodeError();
  }

  private async useBackupCode(admin: MfaAdmin, backupCode: string): Promise<void> {
    const used = await this.repo.useAdminBackupCode(admin.id, hashToken(normaliseBackupCode(backupCode)));
    if (!used) throw new InvalidMfaCodeError();
    const remaining = await this.repo.countUnusedAdminBackupCodes(admin.id);
    this.logger.warn(`Admin ${admin.id} signed in with a backup code (${remaining} left)`);
  }
}
