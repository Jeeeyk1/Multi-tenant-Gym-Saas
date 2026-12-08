import { RefreshTokenUseCase } from './refresh-token.use-case';
import { TokenInvalidError } from '../../domain/errors/token-invalid.error';
import type { AccessTokenService } from '../../../../common/auth/access-token.service';
import type { ConfigService } from '@nestjs/config';
import type { IdentityRepository } from '../../infrastructure/persistence/identity.repository';

const mockRepo = {
  hashToken: jest.fn().mockReturnValue('hashed'),
  findRefreshToken: jest.fn(),
  findOrgMember: jest.fn(),
  findGymStaffWithPermissions: jest.fn(),
  findGymMember: jest.fn(),
  findGymRoleOverrides: jest.fn().mockResolvedValue([]),
  findGymCode: jest.fn().mockResolvedValue('FITMNL'),
  revokeRefreshTokenById: jest.fn().mockResolvedValue(undefined),
  generateRefreshTokenPair: jest.fn().mockReturnValue({ raw: 'new-raw', hash: 'new-hash' }),
  saveRefreshToken: jest.fn().mockResolvedValue(undefined),
} as unknown as IdentityRepository;

const mockJwt = { signUser: jest.fn().mockReturnValue('new-access') } as unknown as AccessTokenService;
const mockConfig = { getOrThrow: jest.fn().mockReturnValue('7d') } as unknown as ConfigService;

describe('RefreshTokenUseCase', () => {
  let useCase: RefreshTokenUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new RefreshTokenUseCase(mockRepo, mockJwt, mockConfig);
  });

  it('throws TokenInvalidError when token is not found', async () => {
    (mockRepo.findRefreshToken as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('bad-token')).rejects.toThrow(TokenInvalidError);
  });

  it('rotates org refresh token and returns new tokens', async () => {
    (mockRepo.findRefreshToken as jest.Mock).mockResolvedValue({
      id: 'rt-1',
      userId: 'user-1',
      deviceInfo: { type: 'org', organizationId: 'org-1' },
    });
    (mockRepo.findOrgMember as jest.Mock).mockResolvedValue({ role: 'OWNER' });

    const result = await useCase.execute('valid-raw-token');

    expect(mockRepo.revokeRefreshTokenById).toHaveBeenCalledWith('rt-1');
    expect(result.accessToken).toBe('new-access');
    expect(result.refreshToken).toBe('new-raw');
  });

  it('rotates gym (staff) refresh token and returns new tokens', async () => {
    (mockRepo.findRefreshToken as jest.Mock).mockResolvedValue({
      id: 'rt-2',
      userId: 'user-2',
      deviceInfo: { type: 'gym', gymId: 'gym-1' },
    });
    (mockRepo.findGymStaffWithPermissions as jest.Mock).mockResolvedValue({
      id: 'staff-1',
      roles: [
        {
          role: {
            name: 'MANAGER',
            rolePermissions: [{ permission: { key: 'members.view' } }],
          },
        },
      ],
    });

    const result = await useCase.execute('valid-gym-token');

    expect(mockRepo.revokeRefreshTokenById).toHaveBeenCalledWith('rt-2');
    expect(mockJwt.signUser).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'gym', gymId: 'gym-1', gymCode: 'FITMNL', roles: ['MANAGER'] }),
    );
    expect(result.refreshToken).toBe('new-raw');
  });

  it('issues member JWT when user is not staff at that gym', async () => {
    (mockRepo.findRefreshToken as jest.Mock).mockResolvedValue({
      id: 'rt-3',
      userId: 'user-3',
      deviceInfo: { type: 'gym', gymId: 'gym-1' },
    });
    (mockRepo.findGymStaffWithPermissions as jest.Mock).mockResolvedValue(null);
    (mockRepo.findGymMember as jest.Mock).mockResolvedValue({ id: 'member-3' });

    await useCase.execute('member-token');

    expect(mockJwt.signUser).toHaveBeenCalledWith(
      expect.objectContaining({
        roles: ['MEMBER'],
        permissions: ['checkins.self', 'announcements.view'],
      }),
    );
  });

  it('throws TokenInvalidError when org member record no longer exists', async () => {
    (mockRepo.findRefreshToken as jest.Mock).mockResolvedValue({
      id: 'rt-4',
      userId: 'user-4',
      deviceInfo: { type: 'org', organizationId: 'org-1' },
    });
    (mockRepo.findOrgMember as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('stale-token')).rejects.toThrow(TokenInvalidError);
  });

  it('throws TokenInvalidError when the user is neither active staff nor a member of the gym', async () => {
    (mockRepo.findRefreshToken as jest.Mock).mockResolvedValue({
      id: 'rt-5',
      userId: 'user-5',
      deviceInfo: { type: 'gym', gymId: 'gym-1' },
    });
    (mockRepo.findGymStaffWithPermissions as jest.Mock).mockResolvedValue(null);
    (mockRepo.findGymMember as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('stale-token')).rejects.toBeInstanceOf(TokenInvalidError);
    expect(mockRepo.findGymMember).toHaveBeenCalledWith('user-5', 'gym-1');
    expect(mockJwt.signUser).not.toHaveBeenCalled();
    expect(mockRepo.saveRefreshToken).not.toHaveBeenCalled();
  });
});
