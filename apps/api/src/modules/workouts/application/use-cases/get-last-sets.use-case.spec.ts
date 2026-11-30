import { Prisma } from '@prisma/client';
import { GetLastSetsUseCase } from './get-last-sets.use-case';
import type { WorkoutsRepository } from '../../infrastructure/persistence/workouts.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const memberCaller: AuthenticatedUser = {
  type: 'gym',
  sub: 'member-user-1',
  gymId: 'gym-1',
  roles: ['MEMBER'],
  permissions: [],
};

const mockRepo = { findMemberByUserId: jest.fn(), findLastSets: jest.fn() } as unknown as jest.Mocked<WorkoutsRepository>;

describe('GetLastSetsUseCase', () => {
  const useCase = new GetLastSetsUseCase(mockRepo);

  beforeEach(() => {
    jest.resetAllMocks();
    mockRepo.findMemberByUserId.mockResolvedValue({ id: 'member-1', status: 'ACTIVE', gym: { timezone: 'Asia/Manila' } });
  });

  it("returns last time's sets for each exercise, once per id", async () => {
    const performedAt = new Date('2026-11-23T09:00:00Z');
    mockRepo.findLastSets.mockResolvedValue([
      {
        exerciseId: 'raise',
        performedAt,
        sets: [{ exerciseId: 'raise', exercisePosition: 0, setNumber: 1, reps: 12, durationSeconds: null, weightKg: new Prisma.Decimal('10.00') }],
      },
    ]);

    const result = await useCase.execute('gym-1', ['raise', 'raise', 'never-done'], memberCaller);

    expect(mockRepo.findLastSets).toHaveBeenCalledWith('member-1', ['raise', 'never-done']);
    expect(result).toEqual([
      { exerciseId: 'raise', performedAt, sets: [{ setNumber: 1, reps: 12, durationSeconds: null, weightKg: 10 }] },
    ]);
  });
});
