import { Logger } from '@nestjs/common';
import { LogFoodUseCase } from './log-food.use-case';
import type { AiRepository } from '../../infrastructure/persistence/ai.repository';
import type { BadgesService } from '../../../badges/badges.service';
import type { StoragePort } from '../../../../common/adapters/storage/storage.port';

const mockRepo = {
  findMemberGymTimezone: jest.fn(),
  createFoodLog: jest.fn(),
  middayOf: jest.fn(),
} as unknown as jest.Mocked<AiRepository>;
const mockBadges = { checkAuto: jest.fn() } as unknown as jest.Mocked<BadgesService>;
const mockStorage = {
  uploadImage: jest.fn(),
  deleteImage: jest.fn(),
  deleteImageByUrl: jest.fn(),
  deleteImagesByPrefix: jest.fn(),
  ownImageUrl: jest.fn(),
} as unknown as jest.Mocked<StoragePort>;

const NOW = new Date('2026-12-01T03:00:00Z'); // 11:00 on Dec 1 in Manila

describe('LogFoodUseCase', () => {
  const useCase = new LogFoodUseCase(mockRepo, mockBadges, mockStorage);

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers().setSystemTime(NOW);
    mockRepo.findMemberGymTimezone.mockResolvedValue('Asia/Manila');
    mockRepo.createFoodLog.mockResolvedValue({ id: 'log-1' } as never);
  });

  afterEach(() => jest.useRealTimers());

  it('logs a meal now when no date is given, or the date is today', async () => {
    await useCase.execute('member-1', 'gym-1', { description: 'Eggs', calories: 150 });
    await useCase.execute('member-1', 'gym-1', { description: 'Eggs', date: '2026-12-01' });

    expect(mockRepo.middayOf).not.toHaveBeenCalled();
    expect(mockBadges.checkAuto).toHaveBeenCalledWith('member-1', 'gym-1', ['NUTRITION_MONTHS']);
    expect(mockRepo.createFoodLog.mock.calls.map((c) => c[1].loggedAt)).toEqual([undefined, undefined]);
  });

  it('adds a meal to an earlier day at midday in the gym timezone', async () => {
    const midday = new Date('2026-11-20T04:00:00Z');
    mockRepo.middayOf.mockResolvedValue(midday);

    await useCase.execute('member-1', 'gym-1', { description: 'Adobo', calories: 600, date: '2026-11-20' });

    expect(mockRepo.middayOf).toHaveBeenCalledWith('2026-11-20', 'Asia/Manila');
    expect(mockRepo.createFoodLog).toHaveBeenCalledWith('member-1', expect.objectContaining({ loggedAt: midday }));
  });

  it.each(['2026-10-31', '2026-12-02'])('rejects %s (older than 30 days or in the future)', async (date) => {
    await expect(useCase.execute('member-1', 'gym-1', { description: 'Rice', date })).rejects.toMatchObject({
      code: 'FOOD_LOG_DATE_OUT_OF_RANGE',
    });
    expect(mockRepo.createFoodLog).not.toHaveBeenCalled();
  });

  it("stores the standard URL of the member's own photo, not the client's string", async () => {
    const sent = 'https://res.cloudinary.com/demo/image/upload/v1/members/member-1/food-logs/a.jpg?x=1#frag';
    const canonical = 'https://res.cloudinary.com/demo/image/upload/v1/members/member-1/food-logs/a.jpg';
    mockStorage.ownImageUrl.mockReturnValue(canonical);

    await useCase.execute('member-1', 'gym-1', { description: 'Adobo', photoUrl: sent });

    expect(mockStorage.ownImageUrl).toHaveBeenCalledWith(sent, ['members/member-1/food-logs']);
    expect(mockRepo.createFoodLog).toHaveBeenCalledWith('member-1', expect.objectContaining({ photoUrl: canonical }));
  });

  it("refuses a photo that is not one of the member's uploads, and logs only the host", async () => {
    mockStorage.ownImageUrl.mockReturnValue(null);
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    await expect(
      useCase.execute('member-1', 'gym-1', { description: 'Adobo', photoUrl: 'https://evil.example/a.jpg?token=secret' }),
    ).rejects.toMatchObject({ code: 'FOOD_LOG_PHOTO_NOT_ALLOWED', statusCode: 422 });
    expect(mockRepo.createFoodLog).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('gym=gym-1 member=member-1 host=evil.example'));
    expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('secret'));
    warn.mockRestore();
  });

  it('does not check storage when no photo is sent', async () => {
    await useCase.execute('member-1', 'gym-1', { description: 'Eggs' });

    expect(mockStorage.ownImageUrl).not.toHaveBeenCalled();
    expect(mockRepo.createFoodLog).toHaveBeenCalledWith('member-1', expect.objectContaining({ photoUrl: undefined }));
  });
});
