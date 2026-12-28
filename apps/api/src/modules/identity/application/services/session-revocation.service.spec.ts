import { Logger } from '@nestjs/common';
import { SessionRevocationService } from './session-revocation.service';
import { SessionEndReason } from '../../../../common/enums';
import type { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import type { ChatSessionsService } from '../../../chat/application/chat-sessions.service';

const mockRepo = {
  revokeGymSessionTokens: jest.fn(),
  revokeAllGymRefreshTokens: jest.fn(),
  findActiveStaffUserIdsWithRole: jest.fn(),
};
const mockChat = { disconnectUser: jest.fn(), disconnectGym: jest.fn(), disconnectUserEverywhere: jest.fn() };

describe('SessionRevocationService', () => {
  const service = new SessionRevocationService(
    mockRepo as unknown as IdentityRepository,
    mockChat as unknown as ChatSessionsService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    mockRepo.revokeGymSessionTokens.mockResolvedValue({ refreshTokens: 2, deviceTokens: 1 });
    mockChat.disconnectUser.mockResolvedValue(undefined);
  });

  it("revokes the user's refresh and push tokens for the gym and closes their chat sockets there", async () => {
    await service.endGymSessions('user-1', 'gym-1', SessionEndReason.STAFF_DEACTIVATED);
    expect(mockRepo.revokeGymSessionTokens).toHaveBeenCalledWith('user-1', 'gym-1');
    expect(mockChat.disconnectUser).toHaveBeenCalledWith('gym-1', 'user-1');
    expect(Logger.prototype.log).toHaveBeenCalledWith(expect.stringContaining('refreshTokens=2 deviceTokens=1'));
  });

  it('still closes sockets when revoking tokens fails, and never throws', async () => {
    mockRepo.revokeGymSessionTokens.mockRejectedValue(new Error('db down'));
    await expect(service.endGymSessions('user-1', 'gym-1', SessionEndReason.MEMBER_SUSPENDED)).resolves.toBeUndefined();
    expect(mockChat.disconnectUser).toHaveBeenCalled();
    expect(Logger.prototype.error).toHaveBeenCalledWith(expect.stringContaining('session tokens not revoked'), expect.any(String));
  });

  it('logs and swallows a socket failure', async () => {
    mockChat.disconnectUser.mockRejectedValue(new Error('socket server down'));
    await expect(service.endGymSessions('user-1', 'gym-1', SessionEndReason.ACCOUNT_DELETED)).resolves.toBeUndefined();
    expect(Logger.prototype.error).toHaveBeenCalledWith(expect.stringContaining('chat sockets not ended'), expect.any(String));
  });

  it('ends every session of a suspended gym: its refresh tokens and all its chat sockets', async () => {
    mockRepo.revokeAllGymRefreshTokens.mockResolvedValue(5);
    await service.endAllGymSessions('gym-1', SessionEndReason.GYM_SUSPENDED);
    expect(mockRepo.revokeAllGymRefreshTokens).toHaveBeenCalledWith('gym-1');
    expect(mockChat.disconnectGym).toHaveBeenCalledWith('gym-1');
  });

  it('still closes the gym sockets when revoking fails', async () => {
    mockRepo.revokeAllGymRefreshTokens.mockRejectedValue(new Error('db down'));
    await expect(service.endAllGymSessions('gym-1', SessionEndReason.GYM_SUSPENDED)).resolves.toBeUndefined();
    expect(mockChat.disconnectGym).toHaveBeenCalledWith('gym-1');
  });

  it('closes chat sockets without revoking tokens (sign-out, role change)', () => {
    service.disconnectChat('gym-1', 'user-1', SessionEndReason.SIGNED_OUT);
    expect(mockChat.disconnectUser).toHaveBeenCalledWith('gym-1', 'user-1');
    expect(mockRepo.revokeGymSessionTokens).not.toHaveBeenCalled();

    service.disconnectChatEverywhere('user-1', SessionEndReason.SESSIONS_REVOKED);
    expect(mockChat.disconnectUserEverywhere).toHaveBeenCalledWith('user-1');
  });

  it("closes the sockets of every active holder of a role whose settings changed", async () => {
    mockRepo.findActiveStaffUserIdsWithRole.mockResolvedValue(['u-1', 'u-2']);
    await service.disconnectRoleHolders('gym-1', 'TRAINER');
    expect(mockRepo.findActiveStaffUserIdsWithRole).toHaveBeenCalledWith('gym-1', 'TRAINER');
    expect(mockChat.disconnectUser).toHaveBeenCalledWith('gym-1', 'u-1');
    expect(mockChat.disconnectUser).toHaveBeenCalledWith('gym-1', 'u-2');
  });
});
