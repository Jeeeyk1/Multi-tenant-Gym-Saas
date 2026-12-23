import { UpdateGymSchedulesUseCase } from './update-gym-schedules.use-case';
import { Permission } from '../../../../common/enums';
import type { GymRepository } from '../../infrastructure/persistence/gym.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = { updateSchedules: jest.fn() } as unknown as jest.Mocked<GymRepository>;
const manager = (permissions: string[] = [Permission.GYM_SETTINGS]): AuthenticatedUser => ({
  sub: 'user-1',
  type: 'gym',
  gymId: 'gym-1',
  roles: ['MANAGER'],
  permissions,
});

const week = [
  { dayOfWeek: 0, isClosed: true },
  { dayOfWeek: 1, openTime: '06:00', closeTime: '22:00', isClosed: false },
  { dayOfWeek: 6, openTime: '08:00', closeTime: '18:00', isClosed: false },
];

describe('UpdateGymSchedulesUseCase', () => {
  const useCase = new UpdateGymSchedulesUseCase(repo);

  beforeEach(() => jest.clearAllMocks());

  it('saves the week for the gym in the URL', async () => {
    await expect(useCase.execute('gym-1', week, manager())).resolves.toBeUndefined();
    expect(repo.updateSchedules).toHaveBeenCalledWith('gym-1', week);
  });

  it.each([-1, 7])('refuses day %i and saves nothing', async (dayOfWeek) => {
    await expect(
      useCase.execute('gym-1', [...week, { dayOfWeek, isClosed: true }], manager()),
    ).rejects.toMatchObject({ code: 'INVALID_DAY_OF_WEEK' });
    expect(repo.updateSchedules).not.toHaveBeenCalled();
  });

  it.each([
    ['closes before it opens', '22:00', '06:00'],
    ['closes when it opens', '09:00', '09:00'],
  ])('refuses an open day that %s', async (_label, openTime, closeTime) => {
    await expect(
      useCase.execute('gym-1', [{ dayOfWeek: 2, openTime, closeTime, isClosed: false }], manager()),
    ).rejects.toMatchObject({ code: 'INVALID_SCHEDULE_TIMES', statusCode: 422 });
    expect(repo.updateSchedules).not.toHaveBeenCalled();
  });

  it('keeps the times of a closed day without checking them', async () => {
    const closed = [{ dayOfWeek: 0, openTime: '22:00', closeTime: '06:00', isClosed: true }];
    await expect(useCase.execute('gym-1', closed, manager())).resolves.toBeUndefined();
  });

    it('refuses staff without gym.settings, and another gym', async () => {
    await expect(useCase.execute('gym-1', week, manager([]))).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
    await expect(useCase.execute('gym-2', week, manager())).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(repo.updateSchedules).not.toHaveBeenCalled();
  });
  it.each(['OWNER', 'CO_OWNER', 'ORG_ADMIN'] as const)('lets an org %s change their gym', async (orgRole) => {
    const caller: AuthenticatedUser = { sub: 'o-1', type: 'org', organizationId: 'org-1', orgRole };
    await useCase.execute('gym-1', week, caller);
    expect(repo.updateSchedules).toHaveBeenCalledTimes(1);
  });

  it('refuses an org token with a role that does not manage gyms, and any other token type', async () => {
    const callers = [
      { sub: 'o-1', type: 'org', organizationId: 'org-1', orgRole: 'VIEWER' },
      { sub: 'o-1', type: 'org', organizationId: 'org-1' },
    ] as unknown as AuthenticatedUser[];
    for (const caller of callers) {
      await expect(useCase.execute('gym-1', week, caller)).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
    }
    const caller = { sub: 'a1', type: 'system_admin', email: 'a@x.com', sessionVersion: 0 } as unknown as AuthenticatedUser;
    await expect(useCase.execute('gym-1', week, caller)).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(repo.updateSchedules).not.toHaveBeenCalled();
  });
});
