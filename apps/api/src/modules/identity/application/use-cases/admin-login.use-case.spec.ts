import * as bcrypt from 'bcrypt';
import { AdminLoginUseCase } from './admin-login.use-case';
import { InvalidCredentialsError } from '../../domain/errors/invalid-credentials.error';
import { LoginType } from '../../../../common/enums';
import type { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import type { LoginLockoutService } from '../services/login-lockout.service';
import type { AccessTokenService } from '../../../../common/auth/access-token.service';

jest.mock('bcrypt');

const mockRepo = { findSystemAdminByEmail: jest.fn() };
const mockTokens = { signAdminMfa: jest.fn().mockReturnValue('mfa-step-token'), signAdmin: jest.fn() };
const mockLockout = {
  run: jest.fn((_t: LoginType, _e: string, _ip: string, attempt: () => Promise<unknown>) => attempt()),
};

const admin = {
  id: 'admin-1',
  email: 'admin@example.com',
  passwordHash: 'hash',
  mfaEnabledAt: null as Date | null,
  isActive: true,
  sessionVersion: 4,
};

describe('AdminLoginUseCase', () => {
  let useCase: AdminLoginUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);
    useCase = new AdminLoginUseCase(
      mockRepo as unknown as IdentityRepository,
      mockTokens as unknown as AccessTokenService,
      mockLockout as unknown as LoginLockoutService,
    );
  });

  it('asks an admin without an authenticator to set one up; no admin token yet', async () => {
    mockRepo.findSystemAdminByEmail.mockResolvedValue(admin);

    const result = await useCase.execute('admin@example.com', 'pw', '203.0.113.7');

    expect(result).toEqual({ mfaSetupRequired: true, mfaToken: 'mfa-step-token' });
    expect(mockTokens.signAdminMfa).toHaveBeenCalledWith('admin-1', 4);
    expect(mockTokens.signAdmin).not.toHaveBeenCalled();
  });

  it('asks an enrolled admin for their code', async () => {
    mockRepo.findSystemAdminByEmail.mockResolvedValue({ ...admin, mfaEnabledAt: new Date() });

    await expect(useCase.execute('admin@example.com', 'pw', '203.0.113.7')).resolves.toEqual({ mfaRequired: true, mfaToken: 'mfa-step-token' });
  });

  it('rejects a wrong password', async () => {
    mockRepo.findSystemAdminByEmail.mockResolvedValue(admin);
    (bcrypt.compare as jest.Mock).mockResolvedValue(false);

    await expect(useCase.execute('admin@example.com', 'bad', '203.0.113.7')).rejects.toThrow(InvalidCredentialsError);
    expect(mockTokens.signAdminMfa).not.toHaveBeenCalled();
  });

  it('rejects a deactivated admin with the right password the same way', async () => {
    mockRepo.findSystemAdminByEmail.mockResolvedValue({ ...admin, isActive: false });

    await expect(useCase.execute('admin@example.com', 'pw', '203.0.113.7')).rejects.toThrow(InvalidCredentialsError);
    expect(mockTokens.signAdminMfa).not.toHaveBeenCalled();
  });

  it('rejects an unknown email the same way', async () => {
    mockRepo.findSystemAdminByEmail.mockResolvedValue(null);
    await expect(useCase.execute('nobody@example.com', 'pw', '203.0.113.7')).rejects.toThrow(InvalidCredentialsError);
    expect(bcrypt.compare).toHaveBeenCalledTimes(1);
  });

  it('runs under the admin lockout without clearing the count on a correct password', async () => {
    mockRepo.findSystemAdminByEmail.mockResolvedValue(admin);
    await useCase.execute('admin@example.com', 'pw', '203.0.113.7');
    expect(mockLockout.run).toHaveBeenCalledWith(LoginType.ADMIN, 'admin@example.com', '203.0.113.7', expect.any(Function), { clearOnSuccess: false });
  });
});
