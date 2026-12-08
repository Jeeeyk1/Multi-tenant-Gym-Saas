import { Logger } from '@nestjs/common';
import { RegisterDeviceTokenUseCase } from './register-device-token.use-case';
import type { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

describe('RegisterDeviceTokenUseCase', () => {
  const repo = { upsertDeviceToken: jest.fn() };
  const useCase = new RegisterDeviceTokenUseCase(repo as unknown as MembersRepository);
  const caller = { type: 'gym', sub: 'user-1', gymId: 'gym-1', roles: ['MEMBER'], permissions: [] } as AuthenticatedUser;
  const dto = { token: 'ExponentPushToken[abc]', platform: 'ios' as const };
  let log: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    log = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  it('saves the token for the caller at the gym in the URL', async () => {
    repo.upsertDeviceToken.mockResolvedValue({ id: 't1', previousUserId: null, previousGymId: null });
    await useCase.execute('gym-1', dto, caller);
    expect(repo.upsertDeviceToken).toHaveBeenCalledWith('user-1', 'gym-1', dto.token, 'ios');
    expect(log).not.toHaveBeenCalled();
  });

  it('logs when the token moves from another person, without the token value', async () => {
    repo.upsertDeviceToken.mockResolvedValue({ id: 't1', previousUserId: 'user-2', previousGymId: 'gym-1' });
    await useCase.execute('gym-1', dto, caller);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('from=user-2 to=user-1'));
    expect(log.mock.calls[0][0]).not.toContain(dto.token);
  });
});
