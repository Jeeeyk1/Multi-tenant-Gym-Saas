import { LogoutUseCase } from './logout.use-case';
import type { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import type { SessionRevocationService } from '../services/session-revocation.service';
import { SessionEndReason } from '../../../../common/enums';

const mockRepo = {
  hashToken: jest.fn().mockReturnValue('hashed'),
  findRefreshToken: jest.fn(),
  revokeRefreshToken: jest.fn().mockResolvedValue(undefined),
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
});
