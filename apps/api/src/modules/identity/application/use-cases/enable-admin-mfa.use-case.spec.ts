import { EnableAdminMfaUseCase } from './enable-admin-mfa.use-case';
import { MfaAlreadyEnabledError, MfaSetupRequiredError } from '../../domain/errors/mfa-state.error';
import { InvalidMfaCodeError } from '../../domain/errors/invalid-mfa-code.error';
import { hashToken } from '../../../../common/auth/token-hash';
import { normaliseBackupCode } from '../../domain/backup-codes';
import { LoginType } from '../../../../common/enums';
import type { AdminMfaChallengeService } from '../services/admin-mfa-challenge.service';
import type { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import type { LoginLockoutService } from '../services/login-lockout.service';

const mockChallenge = { resolve: jest.fn(), acceptTotp: jest.fn(), issueAccessToken: jest.fn().mockReturnValue('admin-token') };
const mockRepo = { enableAdminMfa: jest.fn() };
const mockLockout = { run: jest.fn((_t: LoginType, _e: string, _ip: string, attempt: () => Promise<unknown>) => attempt()) };

const pending = { id: 'a1', email: 'a@x.com', mfaSecretEncrypted: 'enc', mfaEnabledAt: null, mfaLastUsedStep: null };

describe('EnableAdminMfaUseCase', () => {
  const useCase = new EnableAdminMfaUseCase(
    mockChallenge as unknown as AdminMfaChallengeService,
    mockRepo as unknown as IdentityRepository,
    mockLockout as unknown as LoginLockoutService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    mockChallenge.resolve.mockResolvedValue(pending);
    mockChallenge.acceptTotp.mockReturnValue(1000);
    mockRepo.enableAdminMfa.mockResolvedValue(true);
  });

  it('enables MFA, stores only hashes of the 10 backup codes, and signs the admin in', async () => {
    const result = await useCase.execute('step', '123456', '203.0.113.7');

    expect(result.accessToken).toBe('admin-token');
    expect(result.backupCodes).toHaveLength(10);
    const [adminId, step, hashes] = mockRepo.enableAdminMfa.mock.calls[0];
    expect(adminId).toBe('a1');
    expect(step).toBe(1000);
    expect(hashes).toEqual(result.backupCodes.map((c) => hashToken(normaliseBackupCode(c))));
    expect(hashes).not.toContain(result.backupCodes[0]);
  });

  it('counts a wrong code toward the admin lockout', async () => {
    mockChallenge.acceptTotp.mockImplementation(() => {
      throw new InvalidMfaCodeError();
    });
    await expect(useCase.execute('step', '000000', '203.0.113.7')).rejects.toThrow(InvalidMfaCodeError);
    expect(mockLockout.run).toHaveBeenCalledWith(LoginType.ADMIN, 'a@x.com', '203.0.113.7', expect.any(Function));
    expect(mockRepo.enableAdminMfa).not.toHaveBeenCalled();
  });

  it('refuses when another request enabled it first', async () => {
    mockRepo.enableAdminMfa.mockResolvedValue(false);
    await expect(useCase.execute('step', '123456', '203.0.113.7')).rejects.toThrow(InvalidMfaCodeError);
  });

  it('refuses when already enabled', async () => {
    mockChallenge.resolve.mockResolvedValue({ ...pending, mfaEnabledAt: new Date() });
    await expect(useCase.execute('step', '123456', '203.0.113.7')).rejects.toThrow(MfaAlreadyEnabledError);
  });

  it('refuses before setup created a secret', async () => {
    mockChallenge.resolve.mockResolvedValue({ ...pending, mfaSecretEncrypted: null });
    await expect(useCase.execute('step', '123456', '203.0.113.7')).rejects.toThrow(MfaSetupRequiredError);
    expect(mockLockout.run).not.toHaveBeenCalled();
  });
});
