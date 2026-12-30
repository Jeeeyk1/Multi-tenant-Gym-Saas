import { UpsertMyProfileUseCase } from './upsert-my-profile.use-case';
import type { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { GymAuthUser } from '../../../../common/types/auth.types';
import { ActivityLevel, Allergen, DietType, FitnessGoal, Sex } from '../../../../common/enums';

const mockRepo = {
  findMemberByUserId: jest.fn(),
  findMemberById: jest.fn(),
  findMyProfile: jest.fn(),
  findProfileByMemberId: jest.fn(),
  upsertMyProfile: jest.fn(),
  withdrawHealthDataConsent: jest.fn(),
} as unknown as jest.Mocked<MembersRepository>;

function caller(permissions: string[] = []): GymAuthUser {
  return { sub: 'user-1', type: 'gym', gymId: 'gym-1', roles: [], permissions };
}

const profileRow = {
  memberId: 'member-1',
  age: 30,
  healthCaution: true,
  healthDataConsentAt: new Date('2026-11-01T00:00:00Z'),
  allergies: ['PEANUTS'],
  allergyNote: 'kiwi',
};

describe('UpsertMyProfileUseCase', () => {
  let useCase: UpsertMyProfileUseCase;

  beforeEach(() => {
    jest.resetAllMocks();
    mockRepo.findMemberByUserId.mockResolvedValue({ id: 'member-1' } as never);
    mockRepo.upsertMyProfile.mockResolvedValue(profileRow as never);
    useCase = new UpsertMyProfileUseCase(mockRepo);
  });

  it('saves every onboarding field, not just a subset', async () => {
    await useCase.execute(
      'gym-1',
      {
        targetWeightKg: 70,
        daysPerWeek: 4,
        dietType: DietType.VEGETARIAN,
        injuries: 'left knee',
        sex: Sex.FEMALE,
        activityLevel: ActivityLevel.LIGHT,
        fitnessGoal: FitnessGoal.LOSE_WEIGHT,
        healthCaution: true,
      },
      caller(),
    );
    expect(mockRepo.upsertMyProfile).toHaveBeenCalledWith(
      'member-1',
      expect.objectContaining({
        targetWeightKg: 70,
        daysPerWeek: 4,
        dietType: DietType.VEGETARIAN,
        injuries: 'left knee',
        sex: Sex.FEMALE,
        activityLevel: ActivityLevel.LIGHT,
        healthCaution: true,
      }),
    );
  });

  it('passes null through so a goal weight or injury note can be cleared', async () => {
    await useCase.execute('gym-1', { targetWeightKg: null, injuries: null }, caller());
    expect(mockRepo.upsertMyProfile).toHaveBeenCalledWith(
      'member-1',
      expect.objectContaining({ targetWeightKg: null, injuries: null }),
    );
  });

  it('saves allergies and a cleaned note, and clears a blank note', async () => {
    await useCase.execute('gym-1', { allergies: [Allergen.PEANUTS, Allergen.SHELLFISH], allergyNote: '  kiwi,\n mango ' }, caller());
    expect(mockRepo.upsertMyProfile).toHaveBeenCalledWith(
      'member-1',
      expect.objectContaining({ allergies: ['PEANUTS', 'SHELLFISH'], allergyNote: 'kiwi, mango' }),
    );
    await useCase.execute('gym-1', { allergies: [], allergyNote: '   ' }, caller());
    expect(mockRepo.upsertMyProfile.mock.calls[1][1]).toMatchObject({ allergies: [], allergyNote: null });
  });

  it('leaves allergies unchanged when they are not sent', async () => {
    await useCase.execute('gym-1', { age: 31 }, caller());
    const data = mockRepo.upsertMyProfile.mock.calls[0][1];
    expect(data.allergies).toBeUndefined();
    expect(data.allergyNote).toBeUndefined();
  });

  it('records consent the first time it is given', async () => {
    mockRepo.findMyProfile.mockResolvedValue(null);
    await useCase.execute('gym-1', { healthDataConsent: true }, caller());
    const data = mockRepo.upsertMyProfile.mock.calls[0][1];
    expect(data.healthDataConsentAt).toBeInstanceOf(Date);
  });

  it('keeps the original consent time when consent is given again', async () => {
    mockRepo.findMyProfile.mockResolvedValue(profileRow as never);
    await useCase.execute('gym-1', { healthDataConsent: true }, caller());
    expect(mockRepo.upsertMyProfile.mock.calls[0][1].healthDataConsentAt).toBeUndefined();
  });

  it('withdraws consent, which also removes the saved plans', async () => {
    await useCase.execute('gym-1', { healthDataConsent: false, age: 31 }, caller());
    expect(mockRepo.withdrawHealthDataConsent).toHaveBeenCalledWith(
      'member-1',
      expect.objectContaining({ age: 31 }),
    );
    expect(mockRepo.upsertMyProfile).not.toHaveBeenCalled();
  });

  it('rejects a caller from another gym', async () => {
    await expect(useCase.execute('gym-2', {}, caller())).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
  });
});
