import { OrgLoginUseCase } from './org-login.use-case';
import { InvalidCredentialsError } from '../../domain/errors/invalid-credentials.error';
import type { AccessTokenService } from '../../../../common/auth/access-token.service';
import type { ConfigService } from '@nestjs/config';
import type { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import type { LoginLockoutService } from '../services/login-lockout.service';
import { LoginType } from '../../../../common/enums';
import * as bcrypt from 'bcrypt';

jest.mock('bcrypt');

const mockRepo = {
  findOrgBySlug: jest.fn(),
  findUserByEmail: jest.fn(),
  findOrgMember: jest.fn(),
  generateRefreshTokenPair: jest.fn().mockReturnValue({ raw: 'raw-token', hash: 'hash' }),
  saveRefreshToken: jest.fn().mockResolvedValue(undefined),
} as unknown as IdentityRepository;

// Pass-through: the lockout itself is covered in login-lockout.service.spec.ts.
const mockLockout = {
  run: jest.fn((_type: LoginType, _email: string, _ip: string, attempt: () => Promise<unknown>) => attempt()),
} as unknown as LoginLockoutService;

const mockJwt = { signUser: jest.fn().mockReturnValue('access-token') } as unknown as AccessTokenService;

const mockConfig = {
  getOrThrow: jest.fn().mockReturnValue('7d'),
} as unknown as ConfigService;

const validOrg = { id: 'org-1', name: 'Fitlife PH', slug: 'fitlife' };
const validUser = {
  id: 'user-1',
  email: 'owner@fitlife.com',
  fullName: 'Jake',
  passwordHash: 'hashed',
  isActive: true,
  emailVerifiedAt: new Date(),
};
const validMember = { role: 'OWNER' };

describe('OrgLoginUseCase', () => {
  let useCase: OrgLoginUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new OrgLoginUseCase(mockRepo, mockJwt, mockConfig, mockLockout);
  });

  it('returns tokens and user on valid credentials', async () => {
    (mockRepo.findOrgBySlug as jest.Mock).mockResolvedValue(validOrg);
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue(validUser);
    (mockRepo.findOrgMember as jest.Mock).mockResolvedValue(validMember);
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);

    const result = await useCase.execute('fitlife', 'owner@fitlife.com', 'password', '203.0.113.7');

    expect(result.accessToken).toBe('access-token');
    expect(result.refreshToken).toBe('raw-token');
    expect(result.user.id).toBe('user-1');
  });

  it('throws InvalidCredentialsError when org is not found', async () => {
    (mockRepo.findOrgBySlug as jest.Mock).mockResolvedValue(null);

    await expect(
      useCase.execute('unknown', 'a@b.com', 'password', '203.0.113.7'),
    ).rejects.toThrow(InvalidCredentialsError);
    expect(bcrypt.compare).toHaveBeenCalledTimes(1);
  });

  it('throws InvalidCredentialsError when user is not found', async () => {
    (mockRepo.findOrgBySlug as jest.Mock).mockResolvedValue(validOrg);
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue(null);

    await expect(
      useCase.execute('fitlife', 'nobody@fitlife.com', 'password', '203.0.113.7'),
    ).rejects.toThrow(InvalidCredentialsError);
    expect(bcrypt.compare).toHaveBeenCalledTimes(1);
  });

  it('throws InvalidCredentialsError when user is inactive', async () => {
    (mockRepo.findOrgBySlug as jest.Mock).mockResolvedValue(validOrg);
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue({
      ...validUser,
      isActive: false,
    });

    await expect(
      useCase.execute('fitlife', 'owner@fitlife.com', 'password', '203.0.113.7'),
    ).rejects.toThrow(InvalidCredentialsError);
  });

  it('throws InvalidCredentialsError when email is not verified', async () => {
    (mockRepo.findOrgBySlug as jest.Mock).mockResolvedValue(validOrg);
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue({
      ...validUser,
      emailVerifiedAt: null,
    });

    await expect(
      useCase.execute('fitlife', 'owner@fitlife.com', 'password', '203.0.113.7'),
    ).rejects.toThrow(InvalidCredentialsError);
  });

  it('throws InvalidCredentialsError when user has no org membership', async () => {
    (mockRepo.findOrgBySlug as jest.Mock).mockResolvedValue(validOrg);
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue(validUser);
    (mockRepo.findOrgMember as jest.Mock).mockResolvedValue(null);

    await expect(
      useCase.execute('fitlife', 'owner@fitlife.com', 'password', '203.0.113.7'),
    ).rejects.toThrow(InvalidCredentialsError);
  });

  it('throws InvalidCredentialsError when password is wrong', async () => {
    (mockRepo.findOrgBySlug as jest.Mock).mockResolvedValue(validOrg);
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue(validUser);
    (mockRepo.findOrgMember as jest.Mock).mockResolvedValue(validMember);
    (bcrypt.compare as jest.Mock).mockResolvedValue(false);

    await expect(
      useCase.execute('fitlife', 'owner@fitlife.com', 'wrong', '203.0.113.7'),
    ).rejects.toThrow(InvalidCredentialsError);
  });

  it('counts the attempt against the org sign-in lockout for that email', async () => {
    (mockRepo.findOrgBySlug as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('unknown', 'a@b.com', 'password', '203.0.113.7')).rejects.toThrow(InvalidCredentialsError);
    expect(mockLockout.run).toHaveBeenCalledWith(LoginType.ORG, 'a@b.com', '203.0.113.7', expect.any(Function));
  });
});
