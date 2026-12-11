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

  it('refuses staff without gym.settings, and another gym', async () => {
    await expect(useCase.execute('gym-1', week, manager([]))).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
    await expect(useCase.execute('gym-2', week, manager())).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(repo.updateSchedules).not.toHaveBeenCalled();
  });
});
