import { UpdateGymStatusUseCase } from './update-gym-status.use-case';
import type { AdminRepository } from '../../infrastructure/persistence/admin.repository';
import type { SessionRevocationService } from '../../../identity/application/services/session-revocation.service';
import { SessionEndReason } from '../../../../common/enums';

const repo = { findGymStatus: jest.fn(), updateGymStatus: jest.fn() } as unknown as jest.Mocked<AdminRepository>;
const sessions = { endAllGymSessions: jest.fn().mockResolvedValue(undefined) } as unknown as jest.Mocked<SessionRevocationService>;

describe('UpdateGymStatusUseCase', () => {
  const useCase = new UpdateGymStatusUseCase(repo, sessions);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.findGymStatus.mockResolvedValue({ id: 'gym-1', status: 'ACTIVE' });
    (repo.updateGymStatus as jest.Mock).mockImplementation(async (id: string, status: string) => ({ id, name: 'Gym', status }));
  });

  it("suspends the gym and ends every session issued for it", async () => {
    await expect(useCase.execute('gym-1', 'SUSPENDED')).resolves.toEqual({ id: 'gym-1', name: 'Gym', status: 'SUSPENDED' });
    expect(sessions.endAllGymSessions).toHaveBeenCalledWith('gym-1', SessionEndReason.GYM_SUSPENDED);
  });

  it('answers 404 GYM_NOT_FOUND for an unknown gym and changes nothing', async () => {
    repo.findGymStatus.mockResolvedValue(null);

    await expect(useCase.execute('missing', 'SUSPENDED')).rejects.toMatchObject({ statusCode: 404, code: 'GYM_NOT_FOUND' });
    expect(repo.updateGymStatus).not.toHaveBeenCalled();
    expect(sessions.endAllGymSessions).not.toHaveBeenCalled();
  });

  it('leaves sessions alone when the gym is made active again', async () => {
    await useCase.execute('gym-1', 'ACTIVE');
    expect(sessions.endAllGymSessions).not.toHaveBeenCalled();
  });
});
