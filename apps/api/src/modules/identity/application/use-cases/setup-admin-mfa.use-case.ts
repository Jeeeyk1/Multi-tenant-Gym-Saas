import { Injectable } from '@nestjs/common';
import { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import { MfaSecretCipher } from '../../infrastructure/mfa/mfa-secret-cipher';
import { TotpAdapter, type TotpEnrolment } from '../../infrastructure/mfa/totp.adapter';
import { MfaAlreadyEnabledError } from '../../domain/errors/mfa-state.error';
import { AdminMfaChallengeService } from '../services/admin-mfa-challenge.service';

/**
 * First step of enrolment: a new TOTP secret, stored encrypted as pending, returned as a QR code
 * and as text for manual entry. Calling it again before enabling replaces the pending secret.
 */
@Injectable()
export class SetupAdminMfaUseCase {
  constructor(
    private readonly challenge: AdminMfaChallengeService,
    private readonly repo: IdentityRepository,
    private readonly cipher: MfaSecretCipher,
    private readonly totp: TotpAdapter,
  ) {}

  async execute(mfaToken: string): Promise<TotpEnrolment> {
    const admin = await this.challenge.resolve(mfaToken);
    if (admin.mfaEnabledAt) throw new MfaAlreadyEnabledError();

    const secret = this.totp.createSecret();
    const saved = await this.repo.saveAdminPendingMfaSecret(admin.id, this.cipher.encrypt(secret));
    if (!saved) throw new MfaAlreadyEnabledError();

    return this.totp.enrolment(secret, admin.email);
  }
}
