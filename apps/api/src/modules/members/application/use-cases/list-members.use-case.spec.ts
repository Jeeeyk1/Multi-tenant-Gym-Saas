import { ListMembersUseCase } from './list-members.use-case';
import type { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { MemberStatus } from '../../../../common/enums';

const mockRepo = { listMembers: jest.fn(), countMembers: jest.fn() } as unknown as jest.Mocked<MembersRepository>;

const staff: AuthenticatedUser = {
  type: 'gym',
  sub: 'staff-1',
  gymId: 'gym-1',
  roles: ['STAFF'],
  permissions: ['members.view', 'members.details'],
};
const trainer: AuthenticatedUser = { ...staff, sub: 'trainer-1', roles: ['TRAINER'], permissions: ['members.view'] };

describe('ListMembersUseCase', () => {
  let useCase: ListMembersUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new ListMembersUseCase(mockRepo);
    mockRepo.listMembers.mockResolvedValue([]);
    mockRepo.countMembers.mockResolvedValue(0);
  });

  it('passes search and status, and lets staff match on details', async () => {
    await useCase.execute('gym-1', { page: 2, limit: 20, search: 'jo', status: MemberStatus.EXPIRED }, staff);

    const filters = { search: 'jo', status: MemberStatus.EXPIRED, matchDetails: true };
    expect(mockRepo.listMembers).toHaveBeenCalledWith('gym-1', 20, 20, filters);
    expect(mockRepo.countMembers).toHaveBeenCalledWith('gym-1', filters);
  });

  it('only lets trainers search by name', async () => {
    await useCase.execute('gym-1', { search: '@gmail.com' }, trainer);
    expect(mockRepo.listMembers).toHaveBeenCalledWith('gym-1', 0, 20, { search: '@gmail.com', status: undefined, matchDetails: false });
  });
});
