import { GetMyProfileUseCase } from './get-my-profile.use-case';
import type { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = {
  findMemberByUserId: jest.fn(),
  findMyProfile: jest.fn(),
} as unknown as jest.Mocked<MembersRepository>;
const member: AuthenticatedUser = { sub: 'user-1', type: 'gym', gymId: 'gym-1', roles: ['MEMBER'], permissions: [] };

describe('GetMyProfileUseCase', () => {
  const useCase = new GetMyProfileUseCase(repo);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.findMemberByUserId.mockResolvedValue({ id: 'member-1' } as never);
  });

  it("returns the profile of the caller's membership at this gym", async () => {
    repo.findMyProfile.mockResolvedValue({ memberId: 'member-1', onboardingDone: true, fitnessGoal: 'BUILD_MUSCLE' } as never);

    await expect(useCase.execute('gym-1', member)).resolves.toMatchObject({ memberId: 'member-1', onboardingDone: true });
    expect(repo.findMemberByUserId).toHaveBeenCalledWith('gym-1', 'user-1');
    expect(repo.findMyProfile).toHaveBeenCalledWith('member-1');
  });

  it('answers with onboarding not done when there is no profile yet', async () => {
    repo.findMyProfile.mockResolvedValue(null);
    await expect(useCase.execute('gym-1', member)).resolves.toEqual({ memberId: 'member-1', onboardingDone: false });
  });

  it('answers not found when the caller has no membership here', async () => {
    repo.findMemberByUserId.mockResolvedValue(null);
    await expect(useCase.execute('gym-1', member)).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
    expect(repo.findMyProfile).not.toHaveBeenCalled();
  });

  it('refuses a token for another gym', async () => {
    await expect(useCase.execute('gym-2', member)).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(repo.findMemberByUserId).not.toHaveBeenCalled();
  });
});
