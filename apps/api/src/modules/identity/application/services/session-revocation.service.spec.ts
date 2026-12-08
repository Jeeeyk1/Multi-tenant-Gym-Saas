import { Logger } from '@nestjs/common';
import { SessionRevocationService } from './session-revocation.service';
import { SessionEndReason } from '../../../../common/enums';
import type { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import type { ChatSessionsService } from '../../../chat/application/chat-sessions.service';

const mockRepo = { revokeGymRefreshTokens: jest.fn() };
const mockChat = { disconnectUser: jest.fn() };

describe('SessionRevocationService', () => {
  const service = new SessionRevocationService(
    mockRepo as unknown as IdentityRepository,
    mockChat as unknown as ChatSessionsService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    mockRepo.revokeGymRefreshTokens.mockResolvedValue(2);
    mockChat.disconnectUser.mockResolvedValue(undefined);
  });

  it("revokes the user's refresh tokens for the gym and closes their chat sockets there", async () => {
    await service.endGymSessions('user-1', 'gym-1', SessionEndReason.STAFF_DEACTIVATED);
    expect(mockRepo.revokeGymRefreshTokens).toHaveBeenCalledWith('user-1', 'gym-1');
    expect(mockChat.disconnectUser).toHaveBeenCalledWith('gym-1', 'user-1');
  });

  it('still closes sockets when revoking tokens fails, and never throws', async () => {
    mockRepo.revokeGymRefreshTokens.mockRejectedValue(new Error('db down'));
    await expect(service.endGymSessions('user-1', 'gym-1', SessionEndReason.MEMBER_SUSPENDED)).resolves.toBeUndefined();
    expect(mockChat.disconnectUser).toHaveBeenCalled();
    expect(Logger.prototype.error).toHaveBeenCalledWith(expect.stringContaining('refresh tokens not revoked'), expect.any(String));
  });

  it('logs and swallows a socket failure', async () => {
    mockChat.disconnectUser.mockRejectedValue(new Error('socket server down'));
    await expect(service.endGymSessions('user-1', 'gym-1', SessionEndReason.ACCOUNT_DELETED)).resolves.toBeUndefined();
    expect(Logger.prototype.error).toHaveBeenCalledWith(expect.stringContaining('chat sockets not ended'), expect.any(String));
  });
});
