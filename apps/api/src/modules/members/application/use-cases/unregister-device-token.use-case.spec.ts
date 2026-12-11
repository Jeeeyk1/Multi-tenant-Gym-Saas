import { UnregisterDeviceTokenUseCase } from './unregister-device-token.use-case';
import type { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { GymAuthUser } from '../../../../common/types/auth.types';

const repo = { deleteDeviceToken: jest.fn() } as unknown as jest.Mocked<MembersRepository>;
const caller: GymAuthUser = { sub: 'user-1', type: 'gym', gymId: 'gym-1', roles: ['MEMBER'], permissions: [] };

describe('UnregisterDeviceTokenUseCase', () => {
  const useCase = new UnregisterDeviceTokenUseCase(repo);

  beforeEach(() => jest.clearAllMocks());

  it("deletes the token only as the caller's own row", async () => {
    repo.deleteDeviceToken.mockResolvedValue(1);
    await expect(useCase.execute('gym-1', 'ExponentPushToken[x]', caller)).resolves.toBeUndefined();
    expect(repo.deleteDeviceToken).toHaveBeenCalledWith('user-1', 'ExponentPushToken[x]');
  });

  it("answers the same when the token isn't the caller's (nothing deleted)", async () => {
    repo.deleteDeviceToken.mockResolvedValue(0);
    await expect(useCase.execute('gym-1', 'someone-elses', caller)).resolves.toBeUndefined();
  });
});
