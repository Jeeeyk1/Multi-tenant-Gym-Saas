import { SubmitPrUseCase } from './submit-pr.use-case';
import type { LeaderboardRepository } from '../../infrastructure/persistence/leaderboard.repository';
import type { CacheService } from '../../../../common/cache/cache.service';
import type { StoragePort } from '../../../../common/adapters/storage/storage.port';
import type { GymAuthUser } from '../../../../common/types/auth.types';

const mockRepo = {
  findMemberInGym: jest.fn(),
  findMemberByUserId: jest.fn(),
  findExerciseById: jest.fn(),
  createSubmission: jest.fn(),
} as unknown as jest.Mocked<LeaderboardRepository>;

const mockCache = { del: jest.fn() } as unknown as CacheService;
const mockStorage = { ownImageUrl: jest.fn() } as unknown as jest.Mocked<StoragePort>;

const staff: GymAuthUser = {
  sub: 'user-staff',
  type: 'gym',
  gymId: 'gym-1',
  roles: ['TRAINER'],
  permissions: ['leaderboard.review'],
};

const input = { exerciseId: 'ex-1', weightKg: 100, reps: 1, photoUrl: 'https://res.cloudinary.com/demo/image/upload/p.jpg?x=1' };
const canonicalPhoto = 'https://res.cloudinary.com/demo/image/upload/p.jpg';

describe('SubmitPrUseCase — staff submission', () => {
  beforeEach(() => jest.resetAllMocks());

  it('rejects a target member that is not in this gym', async () => {
    mockRepo.findMemberInGym.mockResolvedValue(null);

    const uc = new SubmitPrUseCase(mockRepo, mockCache, mockStorage);
    await expect(
      uc.execute('gym-1', { ...input, targetMemberId: 'member-other-gym' }, staff),
    ).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });

    expect(mockRepo.findMemberInGym).toHaveBeenCalledWith('member-other-gym', 'gym-1');
    expect(mockRepo.findExerciseById).not.toHaveBeenCalled();
  });

  it('refuses a target member who is not active (the PR would be approved straight away)', async () => {
    mockRepo.findMemberInGym.mockResolvedValue({ id: 'member-2', status: 'SUSPENDED', userId: 'user-2' } as never);

    const uc = new SubmitPrUseCase(mockRepo, mockCache, mockStorage);
    await expect(uc.execute('gym-1', { ...input, targetMemberId: 'member-2' }, staff)).rejects.toMatchObject({
      code: 'MEMBER_NOT_ACTIVE',
    });
    expect(mockRepo.createSubmission).not.toHaveBeenCalled();
  });

  it('refuses staff recording an approved PR for themselves', async () => {
    mockRepo.findMemberInGym.mockResolvedValue({ id: 'member-2', status: 'ACTIVE', userId: staff.sub } as never);

    const uc = new SubmitPrUseCase(mockRepo, mockCache, mockStorage);
    await expect(uc.execute('gym-1', { ...input, targetMemberId: 'member-2' }, staff)).rejects.toMatchObject({
      code: 'SELF_REVIEW_NOT_ALLOWED',
    });
    expect(mockRepo.createSubmission).not.toHaveBeenCalled();
  });
});

describe('SubmitPrUseCase — member self-submission', () => {
  beforeEach(() => jest.resetAllMocks());

  const member: GymAuthUser = {
    sub: 'user-member',
    type: 'gym',
    gymId: 'gym-1',
    roles: ['MEMBER'],
    permissions: ['checkins.self', 'announcements.view', 'leaderboard.submit.self'],
  };

  it('saves the PR for the member in the token as PENDING and leaves the board cache alone', async () => {
    mockStorage.ownImageUrl.mockReturnValue(canonicalPhoto);
    mockRepo.findMemberByUserId.mockResolvedValue({ id: 'member-1', status: 'ACTIVE' } as never);
    mockRepo.findExerciseById.mockResolvedValue({ id: 'ex-1', isActive: true, gymId: null } as never);
    mockRepo.createSubmission.mockImplementation(((data: object) => Promise.resolve({ id: 's-1', ...data })) as never);

    const uc = new SubmitPrUseCase(mockRepo, mockCache, mockStorage);
    const result = await uc.execute('gym-1', input, member);

    expect(mockRepo.findMemberByUserId).toHaveBeenCalledWith('user-member', 'gym-1');
    expect(mockRepo.createSubmission).toHaveBeenCalledWith(
      expect.objectContaining({
        memberId: 'member-1',
        status: 'PENDING',
        submissionType: 'SELF',
        submittedByUserId: 'user-member',
        photoUrl: canonicalPhoto,
      }),
    );
    expect(mockStorage.ownImageUrl).toHaveBeenCalledWith(input.photoUrl, ['gyms/gym-1/leaderboard/user-member']);
    expect(result).toMatchObject({ status: 'PENDING' });
    expect(mockCache.del).not.toHaveBeenCalled();
  });

  it("refuses a member who names someone else's memberId (that needs leaderboard.review)", async () => {
    const uc = new SubmitPrUseCase(mockRepo, mockCache, mockStorage);
    await expect(uc.execute('gym-1', { ...input, targetMemberId: 'member-2' }, member)).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    expect(mockRepo.findMemberInGym).not.toHaveBeenCalled();
    expect(mockRepo.createSubmission).not.toHaveBeenCalled();
  });

  it('refuses a token without any PR permission', async () => {
    const uc = new SubmitPrUseCase(mockRepo, mockCache, mockStorage);
    await expect(uc.execute('gym-1', input, { ...member, permissions: ['checkins.self'] })).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    expect(mockRepo.createSubmission).not.toHaveBeenCalled();
  });

  it("refuses a photo the member didn't upload (another member's, or an outside link), saving nothing", async () => {
    mockStorage.ownImageUrl.mockReturnValue(null);
    mockRepo.findMemberByUserId.mockResolvedValue({ id: 'member-1', status: 'ACTIVE' } as never);
    mockRepo.findExerciseById.mockResolvedValue({ id: 'ex-1', isActive: true, gymId: null } as never);

    const uc = new SubmitPrUseCase(mockRepo, mockCache, mockStorage);
    await expect(uc.execute('gym-1', input, member)).rejects.toMatchObject({ code: 'PR_PHOTO_NOT_ALLOWED', statusCode: 422 });
    expect(mockRepo.createSubmission).not.toHaveBeenCalled();
  });

  it('refuses a member who is not active', async () => {
    mockRepo.findMemberByUserId.mockResolvedValue({ id: 'member-1', status: 'EXPIRED' } as never);
    const uc = new SubmitPrUseCase(mockRepo, mockCache, mockStorage);
    await expect(uc.execute('gym-1', input, member)).rejects.toMatchObject({ code: 'MEMBERSHIP_NOT_ACTIVE' });
    expect(mockRepo.createSubmission).not.toHaveBeenCalled();
  });
});
