import { UpsertMemberProfileUseCase } from './upsert-member-profile.use-case';
import type { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { GymAuthUser } from '../../../../common/types/auth.types';

const mockRepo = {
  findMemberById: jest.fn(),
  upsertMyProfile: jest.fn(),
} as unknown as jest.Mocked<MembersRepository>;

const staff: GymAuthUser = { sub: 'user-staff', type: 'gym', gymId: 'gym-1', roles: ['STAFF'], permissions: ['members.edit'] };

describe('UpsertMemberProfileUseCase', () => {
  const useCase = new UpsertMemberProfileUseCase(mockRepo);

  beforeEach(() => jest.resetAllMocks());

  it('refuses to write onto a member who deleted their account', async () => {
    mockRepo.findMemberById.mockResolvedValue({ id: 'member-1', status: 'DELETED' } as never);
    await expect(useCase.execute('gym-1', 'member-1', {} as never, staff)).rejects.toMatchObject({
      code: 'MEMBER_DELETED',
      statusCode: 409,
    });
    expect(mockRepo.upsertMyProfile).not.toHaveBeenCalled();
  });

  it('answers not found for a member outside the gym', async () => {
    mockRepo.findMemberById.mockResolvedValue(null);
    await expect(useCase.execute('gym-1', 'member-x', {} as never, staff)).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
  });
});
