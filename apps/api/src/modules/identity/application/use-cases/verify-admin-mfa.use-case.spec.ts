import { VerifyAdminMfaUseCase } from './verify-admin-mfa.use-case';
import { MfaSetupRequiredError } from '../../domain/errors/mfa-state.error';
import { InvalidMfaCodeError } from '../../domain/errors/invalid-mfa-code.error';
import { ValidationError } from '../../../../common/errors';
import { hashToken } from '../../../../common/auth/token-hash';
import { LoginType } from '../../../../common/enums';
import type { AdminMfaChallengeService } from '../services/admin-mfa-challenge.service';
import type { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import type { LoginLockoutService } from '../services/login-lockout.service';

const mockChallenge = { resolve: jest.fn(), acceptTotp: jest.fn(), issueAccessToken: jest.fn().mockReturnValue('admin-token') };
const mockRepo = { recordAdminMfaStep: jest.fn(), useAdminBackupCode: jest.fn(), countUnusedAdminBackupCodes: jest.fn().mockResolvedValue(9) };
const mockLockout = { run: jest.fn((_t: LoginType, _e: string, _ip: string, attempt: () => Promise<unknown>) => attempt()) };

const enrolled = { id: 'a1', email: 'a@x.com', mfaSecretEncrypted: 'enc', mfaEnabledAt: new Date(), mfaLastUsedStep: 10 };

describe('VerifyAdminMfaUseCase', () => {
  const useCase = new VerifyAdminMfaUseCase(
    mockChallenge as unknown as AdminMfaChallengeService,
    mockRepo as unknown as IdentityRepository,
    mockLockout as unknown as LoginLockoutService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    mockChallenge.resolve.mockResolvedValue(enrolled);
    mockChallenge.acceptTotp.mockReturnValue(11);
    mockRepo.recordAdminMfaStep.mockResolvedValue(true);
    mockRepo.useAdminBackupCode.mockResolvedValue(true);
  });

  it('signs in with an authenticator code and records its time step', async () => {
    await expect(useCase.execute('step', { code: '123456' }, '203.0.113.7')).resolves.toEqual({ accessToken: 'admin-token' });
    expect(mockRepo.recordAdminMfaStep).toHaveBeenCalledWith('a1', 11);
    expect(mockLockout.run).toHaveBeenCalledWith(LoginType.ADMIN, 'a@x.com', '203.0.113.7', expect.any(Function));
  });

  it('refuses a code used by a concurrent request (conditional write lost)', async () => {
    mockRepo.recordAdminMfaStep.mockResolvedValue(false);
    await expect(useCase.execute('step', { code: '123456' }, '203.0.113.7')).rejects.toThrow(InvalidMfaCodeError);
  });

  it('refuses a wrong code', async () => {
    mockChallenge.acceptTotp.mockImplementation(() => {
      throw new InvalidMfaCodeError();
    });
    await expect(useCase.execute('step', { code: '000000' }, '203.0.113.7')).rejects.toThrow(InvalidMfaCodeError);
    expect(mockChallenge.issueAccessToken).not.toHaveBeenCalled();
  });

  it('signs in with an unused backup code, matched by hash', async () => {
    await expect(useCase.execute('step', { backupCode: 'K7MQ-2XZR-P9TF' }, '203.0.113.7')).resolves.toEqual({ accessToken: 'admin-token' });
    expect(mockRepo.useAdminBackupCode).toHaveBeenCalledWith('a1', hashToken('k7mq2xzrp9tf'));
  });

  it('refuses a used or unknown backup code', async () => {
    mockRepo.useAdminBackupCode.mockResolvedValue(false);
    await expect(useCase.execute('step', { backupCode: 'aaaa-bbbb-cccc' }, '203.0.113.7')).rejects.toThrow(InvalidMfaCodeError);
  });

  it('needs exactly one of code and backup code', async () => {
    await expect(useCase.execute('step', {}, '203.0.113.7')).rejects.toThrow(ValidationError);
    await expect(useCase.execute('step', { code: '123456', backupCode: 'x' }, '203.0.113.7')).rejects.toThrow(ValidationError);
    expect(mockChallenge.resolve).not.toHaveBeenCalled();
  });

  it('sends an admin without an authenticator to setup', async () => {
    mockChallenge.resolve.mockResolvedValue({ ...enrolled, mfaEnabledAt: null });
    await expect(useCase.execute('step', { code: '123456' }, '203.0.113.7')).rejects.toThrow(MfaSetupRequiredError);
  });
});
