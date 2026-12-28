import { EditFoodLogUseCase } from './edit-food-log.use-case';
import type { AiRepository } from '../../infrastructure/persistence/ai.repository';
import { Logger } from '@nestjs/common';
import type { BadgesService } from '../../../badges/badges.service';
import type { StoragePort } from '../../../../common/adapters/storage/storage.port';

const mockRepo = {
  findMemberGymTimezone: jest.fn(),
  findFoodLog: jest.fn(),
  updateFoodLog: jest.fn(),
  deleteFoodLog: jest.fn(),
  isFoodPhotoInUse: jest.fn(),
} as unknown as jest.Mocked<AiRepository>;
const mockBadges = { checkAuto: jest.fn() } as unknown as jest.Mocked<BadgesService>;
const mockStorage = {
  uploadImage: jest.fn(),
  deleteImage: jest.fn(),
  deleteImageByUrl: jest.fn(),
  deleteImagesByPrefix: jest.fn(),
  ownImageUrl: jest.fn(),
} as unknown as jest.Mocked<StoragePort>;
const PHOTO = 'https://res.cloudinary.com/demo/image/upload/v1/members/member-1/food-logs/a.jpg';

const NOW = new Date('2026-12-01T03:00:00Z');
/** The photo clean-up runs after remove() returns; this lets it finish. */
const flushBackground = () => new Promise((resolve) => setImmediate(resolve));

describe('EditFoodLogUseCase', () => {
  const useCase = new EditFoodLogUseCase(mockRepo, mockBadges, mockStorage);

  beforeEach(() => {
    jest.resetAllMocks();
    // setImmediate stays real so flushBackground can wait for the photo clean-up.
    jest.useFakeTimers({ doNotFake: ['setImmediate'] }).setSystemTime(NOW);
    mockRepo.findMemberGymTimezone.mockResolvedValue('Asia/Manila');
    mockRepo.updateFoodLog.mockResolvedValue({ id: 'log-1' } as never);
    mockRepo.deleteFoodLog.mockResolvedValue(true);
    mockRepo.isFoodPhotoInUse.mockResolvedValue(false);
    mockStorage.deleteImageByUrl.mockResolvedValue(true);
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('edits a meal from within the last 30 days', async () => {
    mockRepo.findFoodLog.mockResolvedValue({ id: 'log-1', loggedAt: new Date('2026-11-15T04:00:00Z') } as never);

    await useCase.update('member-1', 'gym-1', 'log-1', { calories: 520 }, 'user-1');

    expect(mockRepo.findFoodLog).toHaveBeenCalledWith('log-1', 'member-1');
    expect(mockRepo.updateFoodLog).toHaveBeenCalledWith('log-1', 'member-1', { calories: 520 });
  });

  it('deletes a meal from within the last 30 days', async () => {
    mockRepo.findFoodLog.mockResolvedValue({ id: 'log-1', loggedAt: new Date('2026-12-01T00:30:00Z') } as never);

    await useCase.remove('member-1', 'gym-1', 'log-1', 'user-1');

    expect(mockRepo.deleteFoodLog).toHaveBeenCalledWith('log-1', 'member-1');
    expect(mockStorage.deleteImageByUrl).not.toHaveBeenCalled();
  });

  it("deletes a meal's photo from the member's food photo folder once the meal is gone", async () => {
    mockRepo.findFoodLog.mockResolvedValue({ id: 'log-1', loggedAt: NOW, photoUrl: PHOTO } as never);

    await useCase.remove('member-1', 'gym-1', 'log-1', 'user-1');
    await flushBackground();

    expect(mockRepo.isFoodPhotoInUse).toHaveBeenCalledWith('member-1', PHOTO);
    expect(mockStorage.deleteImageByUrl).toHaveBeenCalledWith(PHOTO, ['members/member-1/food-logs']);
    expect(Logger.prototype.log).toHaveBeenCalledWith('Meal photo clean-up started: log=log-1 gym=gym-1 member=member-1');
    expect(Logger.prototype.log).toHaveBeenCalledWith('Meal photo clean-up finished: log=log-1 gym=gym-1 member=member-1');
  });

  it('answers before the photo is deleted, so a slow storage call cannot time the request out', async () => {
    mockRepo.findFoodLog.mockResolvedValue({ id: 'log-1', loggedAt: NOW, photoUrl: PHOTO } as never);
    mockStorage.deleteImageByUrl.mockReturnValue(new Promise(() => undefined));

    await expect(useCase.remove('member-1', 'gym-1', 'log-1', 'user-1')).resolves.toBeUndefined();
    await flushBackground();

    expect(mockRepo.deleteFoodLog).toHaveBeenCalledWith('log-1', 'member-1');
    expect(mockStorage.deleteImageByUrl).toHaveBeenCalled();
  });

  it('keeps the photo while another meal still uses it', async () => {
    mockRepo.findFoodLog.mockResolvedValue({ id: 'log-1', loggedAt: NOW, photoUrl: PHOTO } as never);
    mockRepo.isFoodPhotoInUse.mockResolvedValue(true);

    await useCase.remove('member-1', 'gym-1', 'log-1', 'user-1');
    await flushBackground();

    expect(mockStorage.deleteImageByUrl).not.toHaveBeenCalled();
  });

  it('still deletes the meal when the photo cannot be deleted, and logs it with ids', async () => {
    mockRepo.findFoodLog.mockResolvedValue({ id: 'log-1', loggedAt: NOW, photoUrl: PHOTO } as never);
    mockStorage.deleteImageByUrl.mockRejectedValue(new Error('cloudinary down'));

    await expect(useCase.remove('member-1', 'gym-1', 'log-1', 'user-1')).resolves.toBeUndefined();
    await flushBackground();

    expect(Logger.prototype.error).toHaveBeenCalledWith(
      'Meal photo not deleted: log=log-1 gym=gym-1 member=member-1',
      expect.any(String),
    );
  });

  it("won't change a meal older than 30 days", async () => {
    mockRepo.findFoodLog.mockResolvedValue({ id: 'log-1', loggedAt: new Date('2026-10-30T04:00:00Z') } as never);

    await expect(useCase.remove('member-1', 'gym-1', 'log-1', 'user-1')).rejects.toMatchObject({ code: 'FOOD_LOG_TOO_OLD' });
    expect(mockRepo.deleteFoodLog).not.toHaveBeenCalled();
  });

  it("returns 404 for another member's meal", async () => {
    mockRepo.findFoodLog.mockResolvedValue(null);

    await expect(useCase.update('member-1', 'gym-1', 'log-9', { calories: 1 }, 'user-1')).rejects.toMatchObject({
      code: 'FOOD_LOG_NOT_FOUND',
    });
    expect(mockRepo.updateFoodLog).not.toHaveBeenCalled();
  });

  it('uses the gym timezone to decide the day: 11:30 pm UTC on Oct 31 is Nov 1 in Manila, still editable', async () => {
    mockRepo.findFoodLog.mockResolvedValue({ id: 'log-1', loggedAt: new Date('2026-10-31T23:30:00Z') } as never);

    await useCase.update('member-1', 'gym-1', 'log-1', { description: 'Late snack' }, 'user-1');

    expect(mockRepo.updateFoodLog).toHaveBeenCalled();
  });

  it('returns 404, not an error, when the meal was deleted between the check and the write', async () => {
    mockRepo.findFoodLog.mockResolvedValue({ id: 'log-1', loggedAt: new Date('2026-11-30T04:00:00Z') } as never);
    mockRepo.deleteFoodLog.mockResolvedValue(false);
    mockRepo.updateFoodLog.mockResolvedValue(null);

    await expect(useCase.remove('member-1', 'gym-1', 'log-1', 'user-1')).rejects.toMatchObject({ code: 'FOOD_LOG_NOT_FOUND' });
    await expect(useCase.update('member-1', 'gym-1', 'log-1', { calories: 2 }, 'user-1')).rejects.toMatchObject({
      code: 'FOOD_LOG_NOT_FOUND',
    });
  });
});
