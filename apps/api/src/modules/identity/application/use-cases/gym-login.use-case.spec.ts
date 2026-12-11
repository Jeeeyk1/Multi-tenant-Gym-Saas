import { GymLoginUseCase } from './gym-login.use-case';
import { InvalidCredentialsError } from '../../domain/errors/invalid-credentials.error';
import { GymCodeNotFoundError } from '../../domain/errors/gym-code-not-found.error';
import type { AccessTokenService } from '../../../../common/auth/access-token.service';
import type { ConfigService } from '@nestjs/config';
import type { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import type { LoginLockoutService } from '../services/login-lockout.service';
import { LoginType } from '../../../../common/enums';
import * as bcrypt from 'bcrypt';

jest.mock('bcrypt');

const mockRepo = {
  findGymByCode: jest.fn(),
  findUserByEmail: jest.fn(),
  findGymStaffWithPermissions: jest.fn(),
  findGymMember: jest.fn(),
  findGymRoleOverrides: jest.fn().mockResolvedValue([]),
  generateRefreshTokenPair: jest.fn().mockReturnValue({ raw: 'raw-token', hash: 'hash' }),
  saveRefreshToken: jest.fn().mockResolvedValue(undefined),
} as unknown as IdentityRepository;

// Pass-through: the lockout itself is covered in login-lockout.service.spec.ts.
const mockLockout = {
  run: jest.fn((_type: LoginType, _email: string, _ip: string, attempt: () => Promise<unknown>) => attempt()),
} as unknown as LoginLockoutService;

const mockJwt = { signUser: jest.fn().mockReturnValue('access-token') } as unknown as AccessTokenService;
const mockConfig = { getOrThrow: jest.fn().mockReturnValue('7d') } as unknown as ConfigService;

const validGym = { id: 'gym-1', name: 'Fitlife Manila', code: 'FITMNL' };
const validUser = {
  id: 'user-1',
  email: 'staff@gym.com',
  fullName: 'Staff',
  passwordHash: 'hashed',
  isActive: true,
  emailVerifiedAt: new Date(),
};
const staffRecord = {
  id: 'staff-1',
  roles: [
    {
      role: {
        name: 'MANAGER',
        rolePermissions: [
          { permission: { key: 'members.view' } },
          { permission: { key: 'members.create' } },
        ],
      },
    },
  ],
};

describe('GymLoginUseCase', () => {
  let useCase: GymLoginUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new GymLoginUseCase(mockRepo, mockJwt, mockConfig, mockLockout);
  });

  it('returns staff JWT with permissions union on valid staff login', async () => {
    (mockRepo.findGymByCode as jest.Mock).mockResolvedValue(validGym);
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue(validUser);
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);
    (mockRepo.findGymStaffWithPermissions as jest.Mock).mockResolvedValue(staffRecord);

    const result = await useCase.execute('FITMNL', 'staff@gym.com', 'password', '203.0.113.7');

    expect(result.accessToken).toBe('access-token');
    expect(mockJwt.signUser).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'gym',
        gymId: 'gym-1',
        gymCode: 'FITMNL',
        roles: ['MANAGER'],
        permissions: expect.arrayContaining(['members.view', 'members.create']),
      }),
    );
  });

  it('adds the member role for staff who are also members of the gym', async () => {
    (mockRepo.findGymByCode as jest.Mock).mockResolvedValue(validGym);
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue(validUser);
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);
    (mockRepo.findGymStaffWithPermissions as jest.Mock).mockResolvedValue(staffRecord);
    (mockRepo.findGymMember as jest.Mock).mockResolvedValue({ id: 'member-1', status: 'ACTIVE' });

    await useCase.execute('FITMNL', 'staff@gym.com', 'password', '203.0.113.7');

    expect(mockJwt.signUser).toHaveBeenCalledWith(
      expect.objectContaining({
        roles: ['MANAGER', 'MEMBER'],
        permissions: expect.arrayContaining(['members.view', 'checkins.self', 'announcements.view']),
      }),
    );
  });

  it('returns member JWT with fixed permissions on valid member login', async () => {
    (mockRepo.findGymByCode as jest.Mock).mockResolvedValue(validGym);
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue(validUser);
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);
    (mockRepo.findGymStaffWithPermissions as jest.Mock).mockResolvedValue(null);
    (mockRepo.findGymMember as jest.Mock).mockResolvedValue({ id: 'member-1', status: 'ACTIVE' });

    const result = await useCase.execute('FITMNL', 'member@gym.com', 'password', '203.0.113.7');

    expect(result.accessToken).toBe('access-token');
    expect(mockJwt.signUser).toHaveBeenCalledWith(
      expect.objectContaining({
        roles: ['MEMBER'],
        permissions: ['checkins.self', 'announcements.view', 'leaderboard.submit.self'],
      }),
    );
  });

  it('tells a suspended member (correct password, not staff) that the membership is suspended', async () => {
    (mockRepo.findGymByCode as jest.Mock).mockResolvedValue(validGym);
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue(validUser);
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);
    (mockRepo.findGymStaffWithPermissions as jest.Mock).mockResolvedValue(null);
    (mockRepo.findGymMember as jest.Mock).mockResolvedValue({ id: 'member-1', status: 'SUSPENDED' });

    await expect(useCase.execute('FITMNL', 'member@gym.com', 'password', '203.0.113.7')).rejects.toMatchObject({
      code: 'MEMBERSHIP_SUSPENDED',
      statusCode: 403,
    });
    expect(mockJwt.signUser).not.toHaveBeenCalled();
  });

  it('does not reveal a suspension to a wrong password', async () => {
    (mockRepo.findGymByCode as jest.Mock).mockResolvedValue(validGym);
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue(validUser);
    (bcrypt.compare as jest.Mock).mockResolvedValue(false);
    (mockRepo.findGymMember as jest.Mock).mockResolvedValue({ id: 'member-1', status: 'SUSPENDED' });

    await expect(useCase.execute('FITMNL', 'member@gym.com', 'wrong', '203.0.113.7')).rejects.toThrow(InvalidCredentialsError);
  });

  it('lets active staff whose own membership is suspended sign in as staff, without the member role', async () => {
    (mockRepo.findGymByCode as jest.Mock).mockResolvedValue(validGym);
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue(validUser);
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);
    (mockRepo.findGymStaffWithPermissions as jest.Mock).mockResolvedValue(staffRecord);
    (mockRepo.findGymMember as jest.Mock).mockResolvedValue({ id: 'member-1', status: 'SUSPENDED' });

    await expect(useCase.execute('FITMNL', 'staff@gym.com', 'password', '203.0.113.7')).resolves.toBeDefined();
    expect(mockJwt.signUser).toHaveBeenCalledWith(expect.objectContaining({ roles: ['MANAGER'] }));
  });

  it('refuses a deleted membership like no membership', async () => {
    (mockRepo.findGymByCode as jest.Mock).mockResolvedValue(validGym);
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue(validUser);
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);
    (mockRepo.findGymStaffWithPermissions as jest.Mock).mockResolvedValue(null);
    (mockRepo.findGymMember as jest.Mock).mockResolvedValue({ id: 'member-1', status: 'DELETED' });

    await expect(useCase.execute('FITMNL', 'member@gym.com', 'password', '203.0.113.7')).rejects.toThrow(InvalidCredentialsError);
  });

  it('says the gym code is not found (not a wrong password) when the code is not a gym, e.g. an org slug', async () => {
    (mockRepo.findGymByCode as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('DEV-ORG', 'a@b.com', 'pw', '203.0.113.7')).rejects.toThrow(GymCodeNotFoundError);
    expect(mockRepo.findUserByEmail).not.toHaveBeenCalled();
  });

  it('throws InvalidCredentialsError when user is not found', async () => {
    (mockRepo.findGymByCode as jest.Mock).mockResolvedValue(validGym);
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('FITMNL', 'nobody@gym.com', 'pw', '203.0.113.7')).rejects.toThrow(
      InvalidCredentialsError,
    );
    // Same bcrypt work as a wrong password, so timing doesn't reveal the account is missing.
    expect(bcrypt.compare).toHaveBeenCalledTimes(1);
  });

  it('throws InvalidCredentialsError when password is wrong', async () => {
    (mockRepo.findGymByCode as jest.Mock).mockResolvedValue(validGym);
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue(validUser);
    (bcrypt.compare as jest.Mock).mockResolvedValue(false);

    await expect(useCase.execute('FITMNL', 'staff@gym.com', 'wrong', '203.0.113.7')).rejects.toThrow(
      InvalidCredentialsError,
    );
  });

  it('throws InvalidCredentialsError when user has no staff or member record', async () => {
    (mockRepo.findGymByCode as jest.Mock).mockResolvedValue(validGym);
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue(validUser);
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);
    (mockRepo.findGymStaffWithPermissions as jest.Mock).mockResolvedValue(null);
    (mockRepo.findGymMember as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('FITMNL', 'staff@gym.com', 'password', '203.0.113.7')).rejects.toThrow(
      InvalidCredentialsError,
    );
  });

  it('deduplicates permissions when multiple roles share a permission', async () => {
    const staffWithDuplicates = {
      id: 'staff-2',
      roles: [
        {
          role: {
            name: 'MANAGER',
            rolePermissions: [{ permission: { key: 'members.view' } }],
          },
        },
        {
          role: {
            name: 'FRONT_DESK',
            rolePermissions: [{ permission: { key: 'members.view' } }],
          },
        },
      ],
    };
    (mockRepo.findGymByCode as jest.Mock).mockResolvedValue(validGym);
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue(validUser);
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);
    (mockRepo.findGymStaffWithPermissions as jest.Mock).mockResolvedValue(staffWithDuplicates);

    await useCase.execute('FITMNL', 'staff@gym.com', 'password', '203.0.113.7');

    const signedPayload = (mockJwt.signUser as jest.Mock).mock.calls[0][0];
    const permCount = signedPayload.permissions.filter(
      (p: string) => p === 'members.view',
    ).length;
    expect(permCount).toBe(1);
  });

  it('counts the attempt against the gym sign-in lockout for that email', async () => {
    (mockRepo.findGymByCode as jest.Mock).mockResolvedValue(validGym);
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('FITMNL', 'staff@gym.com', 'password', '203.0.113.7')).rejects.toThrow(InvalidCredentialsError);
    expect(mockLockout.run).toHaveBeenCalledWith(LoginType.GYM, 'staff@gym.com', '203.0.113.7', expect.any(Function));
  });
});
