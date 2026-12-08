import { SetupAdminMfaUseCase } from './setup-admin-mfa.use-case';
import { MfaAlreadyEnabledError } from '../../domain/errors/mfa-state.error';
import type { AdminMfaChallengeService } from '../services/admin-mfa-challenge.service';
import type { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import type { MfaSecretCipher } from '../../infrastructure/mfa/mfa-secret-cipher';
import type { TotpAdapter } from '../../infrastructure/mfa/totp.adapter';

const mockChallenge = { resolve: jest.fn() };
const mockRepo = { saveAdminPendingMfaSecret: jest.fn() };
const mockCipher = { encrypt: jest.fn().mockReturnValue('v1:enc') };
const enrolment = { secret: 'SECRET', otpauthUrl: 'otpauth://totp/x', qrCodeDataUrl: 'data:image/png;base64,x' };
const mockTotp = { createSecret: jest.fn().mockReturnValue('SECRET'), enrolment: jest.fn().mockResolvedValue(enrolment) };

const pendingAdmin = { id: 'a1', email: 'a@x.com', mfaSecretEncrypted: null, mfaEnabledAt: null, mfaLastUsedStep: null };

describe('SetupAdminMfaUseCase', () => {
  const useCase = new SetupAdminMfaUseCase(
    mockChallenge as unknown as AdminMfaChallengeService,
    mockRepo as unknown as IdentityRepository,
    mockCipher as unknown as MfaSecretCipher,
    mockTotp as unknown as TotpAdapter,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    mockRepo.saveAdminPendingMfaSecret.mockResolvedValue(true);
  });

  it('stores the new secret encrypted and returns the QR code and manual key', async () => {
    mockChallenge.resolve.mockResolvedValue(pendingAdmin);

    await expect(useCase.execute('step')).resolves.toEqual(enrolment);
    expect(mockCipher.encrypt).toHaveBeenCalledWith('SECRET');
    expect(mockRepo.saveAdminPendingMfaSecret).toHaveBeenCalledWith('a1', 'v1:enc');
    expect(mockTotp.enrolment).toHaveBeenCalledWith('SECRET', 'a@x.com');
  });

  it('refuses when an authenticator is already enabled', async () => {
    mockChallenge.resolve.mockResolvedValue({ ...pendingAdmin, mfaEnabledAt: new Date() });
    await expect(useCase.execute('step')).rejects.toThrow(MfaAlreadyEnabledError);
    expect(mockRepo.saveAdminPendingMfaSecret).not.toHaveBeenCalled();
  });

  it('refuses when enrolment finished in another request meanwhile', async () => {
    mockChallenge.resolve.mockResolvedValue(pendingAdmin);
    mockRepo.saveAdminPendingMfaSecret.mockResolvedValue(false);
    await expect(useCase.execute('step')).rejects.toThrow(MfaAlreadyEnabledError);
  });
});
