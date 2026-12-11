import { ListRoleSettingsUseCase } from './list-role-settings.use-case';
import { UpdateRoleSettingUseCase } from './update-role-setting.use-case';
import { RoleSettingKey } from '../../../../common/auth/role-settings';
import type { RoleSettingsRepository } from '../../infrastructure/persistence/role-settings.repository';
import type { GymAuthUser } from '../../../../common/types/auth.types';
import type { SessionRevocationService } from '../../../identity/application/services/session-revocation.service';

const repo = {
  roleHasPermission: jest.fn(),
  findOverride: jest.fn(),
  setOverride: jest.fn(),
} as unknown as jest.Mocked<RoleSettingsRepository>;
const sessions = { disconnectRoleHolders: jest.fn().mockResolvedValue(undefined) } as unknown as jest.Mocked<SessionRevocationService>;

const owner: GymAuthUser = { sub: 'owner-1', type: 'gym', gymId: 'gym-1', roles: ['OWNER'], permissions: ['gym.settings'] };
const staff: GymAuthUser = { sub: 'staff-1', type: 'gym', gymId: 'gym-1', roles: ['STAFF'], permissions: ['leaderboard.manage'] };

describe('role settings', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    repo.roleHasPermission.mockResolvedValue(true);
    repo.findOverride.mockResolvedValue(null);
  });

  it('lists each setting with its default and the gym value', async () => {
    repo.findOverride.mockResolvedValue({ isGranted: false } as never);
    const [setting] = await new ListRoleSettingsUseCase(repo).execute('gym-1', owner);
    expect(setting).toMatchObject({ key: RoleSettingKey.STAFF_MANAGES_LEADERBOARD, enabled: false, enabledByDefault: true });
  });

  it('falls back to the role default when the gym has not changed it', async () => {
    const [setting] = await new ListRoleSettingsUseCase(repo).execute('gym-1', owner);
    expect(setting).toMatchObject({ enabled: true, enabledByDefault: true });
  });

  it('stores a change from the default and clears it when switched back', async () => {
    const useCase = new UpdateRoleSettingUseCase(repo, sessions);
    await useCase.execute('gym-1', RoleSettingKey.STAFF_MANAGES_LEADERBOARD, false, owner);
    expect(repo.setOverride).toHaveBeenLastCalledWith('gym-1', 'STAFF', 'leaderboard.manage', expect.objectContaining({ isGranted: false, isDefault: false }));
    // Open chat sockets of that role carry the old permissions.
    expect(sessions.disconnectRoleHolders).toHaveBeenCalledWith('gym-1', 'STAFF');

    repo.findOverride.mockResolvedValue({ isGranted: false } as never);
    await useCase.execute('gym-1', RoleSettingKey.STAFF_MANAGES_LEADERBOARD, true, owner);
    expect(repo.setOverride).toHaveBeenLastCalledWith('gym-1', 'STAFF', 'leaderboard.manage', expect.objectContaining({ isGranted: true, isDefault: true }));
  });

  it('does nothing when the value is unchanged', async () => {
    await new UpdateRoleSettingUseCase(repo, sessions).execute('gym-1', RoleSettingKey.STAFF_MANAGES_LEADERBOARD, true, owner);
    expect(repo.setOverride).not.toHaveBeenCalled();
    expect(sessions.disconnectRoleHolders).not.toHaveBeenCalled();
  });

  it("refuses another gym's settings", async () => {
    await expect(new ListRoleSettingsUseCase(repo).execute('gym-2', owner)).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
  });

  it('is for owners only (gym.settings)', async () => {
    await expect(new UpdateRoleSettingUseCase(repo, sessions).execute('gym-1', RoleSettingKey.STAFF_MANAGES_LEADERBOARD, false, staff)).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    expect(repo.setOverride).not.toHaveBeenCalled();
  });

  it('rejects an unknown setting', async () => {
    await expect(new UpdateRoleSettingUseCase(repo, sessions).execute('gym-1', 'NOPE', false, owner)).rejects.toMatchObject({
      code: 'ROLE_SETTING_NOT_FOUND',
    });
  });
});
