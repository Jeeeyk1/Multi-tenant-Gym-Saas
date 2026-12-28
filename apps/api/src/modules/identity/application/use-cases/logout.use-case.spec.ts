import { LogoutUseCase } from './logout.use-case';
import type { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import type { SessionRevocationService } from '../services/session-revocation.service';
import { SessionEndReason } from '../../../../common/enums';

const mockRepo = {
  hashToken: jest.fn().mockReturnValue('hashed'),
  findRefreshToken: jest.fn(),
  revokeRefreshToken: jest.fn().mockResolvedValue(undefined),
  deleteUserDeviceToken: jest.fn().mockResolvedValue(1),
} as unknown as jest.Mocked<IdentityRepository>;

const mockSessions = { disconnectChat: jest.fn() } as unknown as jest.Mocked<SessionRevocationService>;

const stored = (over: Record<string, unknown> = {}) => ({
  id: 'rt-1',
  userId: 'user-1',
  deviceInfo: { type: 'gym', gymId: 'gym-1' },
  isRevoked: false,
  replacedAt: null,
  expiresAt: new Date(Date.now() + 60_000),
  ...over,
});

describe('LogoutUseCase', () => {
  let useCase: LogoutUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new LogoutUseCase(mockRepo, mockSessions);
  });

  it('revokes the refresh token and closes the chat sockets at that gym', async () => {
    mockRepo.findRefreshToken.mockResolvedValue(stored() as never);

    await useCase.execute('raw-token');
    expect(mockRepo.hashToken).toHaveBeenCalledWith('raw-token');
    expect(mockRepo.revokeRefreshToken).toHaveBeenCalledWith('hashed');
    expect(mockSessions.disconnectChat).toHaveBeenCalledWith('gym-1', 'user-1', SessionEndReason.SIGNED_OUT);
  });

  it('has no sockets to close for an organisation session', async () => {
    mockRepo.findRefreshToken.mockResolvedValue(stored({ deviceInfo: { type: 'org', organizationId: 'org-1' } }) as never);

    await useCase.execute('raw-token');
    expect(mockSessions.disconnectChat).not.toHaveBeenCalled();
  });

  it('does nothing more for a token that was already revoked', async () => {
    mockRepo.findRefreshToken.mockResolvedValue(stored({ isRevoked: true }) as never);

    await useCase.execute('raw-token');
    expect(mockSessions.disconnectChat).not.toHaveBeenCalled();
  });

  it('does not throw when token does not exist (idempotent)', async () => {
    mockRepo.findRefreshToken.mockResolvedValue(null);
    await expect(useCase.execute('nonexistent')).resolves.toBeUndefined();
    expect(mockSessions.disconnectChat).not.toHaveBeenCalled();
  });

  it("deletes the device's push token for the refresh token's user", async () => {
    mockRepo.findRefreshToken.mockResolvedValue(stored() as never);

    await useCase.execute('raw-token', 'ExponentPushToken[abc]');
    expect(mockRepo.deleteUserDeviceToken).toHaveBeenCalledWith('user-1', 'ExponentPushToken[abc]');
  });

  it('still deletes the push token when the refresh token was already revoked (a retried sign-out)', async () => {
    mockRepo.findRefreshToken.mockResolvedValue(stored({ isRevoked: true }) as never);

    await useCase.execute('raw-token', 'ExponentPushToken[abc]');
    expect(mockRepo.deleteUserDeviceToken).toHaveBeenCalledWith('user-1', 'ExponentPushToken[abc]');
    expect(mockSessions.disconnectChat).not.toHaveBeenCalled();
  });

  it('deletes no push token for an unknown refresh token, or when none is sent', async () => {
    mockRepo.findRefreshToken.mockResolvedValue(null);
    await useCase.execute('nonexistent', 'ExponentPushToken[abc]');

    mockRepo.findRefreshToken.mockResolvedValue(stored() as never);
    await useCase.execute('raw-token');
    expect(mockRepo.deleteUserDeviceToken).not.toHaveBeenCalled();
  });
});
