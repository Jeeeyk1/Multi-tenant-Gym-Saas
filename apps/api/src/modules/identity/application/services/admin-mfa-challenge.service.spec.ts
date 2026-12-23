import { AdminMfaChallengeService, type MfaAdmin } from './admin-mfa-challenge.service';
import { MfaTokenInvalidError } from '../../domain/errors/mfa-token-invalid.error';
import { InvalidMfaCodeError } from '../../domain/errors/invalid-mfa-code.error';
import { MfaSetupRequiredError } from '../../domain/errors/mfa-state.error';
import type { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import type { AccessTokenService } from '../../../../common/auth/access-token.service';
import type { MfaSecretCipher } from '../../infrastructure/mfa/mfa-secret-cipher';
import type { TotpAdapter } from '../../infrastructure/mfa/totp.adapter';

const mockRepo = { findSystemAdminForMfa: jest.fn() };
const mockTokens = { verifyAdminMfa: jest.fn(), signAdmin: jest.fn().mockReturnValue('admin-token') };
const mockCipher = { decrypt: jest.fn().mockReturnValue('SECRET') };
const mockTotp = { matchStep: jest.fn() };

const admin: MfaAdmin = {
  id: 'a1',
  email: 'a@x.com',
  mfaSecretEncrypted: 'enc',
  mfaEnabledAt: new Date(),
  mfaLastUsedStep: 41,
  isActive: true,
  sessionVersion: 2,
};

describe('AdminMfaChallengeService', () => {
  const service = new AdminMfaChallengeService(
    mockRepo as unknown as IdentityRepository,
    mockTokens as unknown as AccessTokenService,
    mockCipher as unknown as MfaSecretCipher,
    mockTotp as unknown as TotpAdapter,
  );

  beforeEach(() => jest.clearAllMocks());

  it('resolves the admin named by a valid step token', async () => {
    mockTokens.verifyAdminMfa.mockReturnValue({ sub: 'a1', type: 'admin_mfa', sessionVersion: 2 });
    mockRepo.findSystemAdminForMfa.mockResolvedValue(admin);
    await expect(service.resolve('t')).resolves.toBe(admin);
    expect(mockRepo.findSystemAdminForMfa).toHaveBeenCalledWith('a1');
  });

  it('rejects an expired or wrong-audience step token', async () => {
    mockTokens.verifyAdminMfa.mockImplementation(() => {
      throw new Error('jwt expired');
    });
    await expect(service.resolve('t')).rejects.toThrow(MfaTokenInvalidError);
    expect(mockRepo.findSystemAdminForMfa).not.toHaveBeenCalled();
  });

  it('rejects a step token for an admin that no longer exists', async () => {
    mockTokens.verifyAdminMfa.mockReturnValue({ sub: 'gone', type: 'admin_mfa', sessionVersion: 0 });
    mockRepo.findSystemAdminForMfa.mockResolvedValue(null);
    await expect(service.resolve('t')).rejects.toThrow(MfaTokenInvalidError);
  });

  it('rejects a step token for an admin deactivated since the password step', async () => {
    mockTokens.verifyAdminMfa.mockReturnValue({ sub: 'a1', type: 'admin_mfa', sessionVersion: 2 });
    mockRepo.findSystemAdminForMfa.mockResolvedValue({ ...admin, isActive: false });
    await expect(service.resolve('t')).rejects.toThrow(MfaTokenInvalidError);
  });

  it.each([
    ['an older session version', 1],
    ['no session version (issued before versions existed)', undefined],
  ])('rejects a step token with %s', async (_label, sessionVersion) => {
    mockTokens.verifyAdminMfa.mockReturnValue({ sub: 'a1', type: 'admin_mfa', sessionVersion });
    mockRepo.findSystemAdminForMfa.mockResolvedValue(admin);
    await expect(service.resolve('t')).rejects.toThrow(MfaTokenInvalidError);
  });

  it('accepts a code after the last used step', () => {
    mockTotp.matchStep.mockReturnValue(42);
    expect(service.acceptTotp(admin, '123456')).toBe(42);
    expect(mockTotp.matchStep).toHaveBeenCalledWith('SECRET', '123456', 41);
  });

  it('rejects a code that does not match', () => {
    mockTotp.matchStep.mockReturnValue(null);
    expect(() => service.acceptTotp(admin, '000000')).toThrow(InvalidMfaCodeError);
  });

  it('needs a secret before any code can be checked', () => {
    expect(() => service.acceptTotp({ ...admin, mfaSecretEncrypted: null }, '123456')).toThrow(MfaSetupRequiredError);
  });

  it('issues the admin access token', () => {
    expect(service.issueAccessToken(admin)).toBe('admin-token');
    expect(mockTokens.signAdmin).toHaveBeenCalledWith({ sub: 'a1', type: 'system_admin', email: 'a@x.com', sessionVersion: 2 });
  });
});
