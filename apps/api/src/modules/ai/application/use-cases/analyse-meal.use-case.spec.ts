import { Logger } from '@nestjs/common';
import { AnalyseMealUseCase } from './analyse-meal.use-case';
import type { AiProviderPort } from '../../../../common/adapters/ai/ai-provider.port';
import type { VisionProviderPort } from '../../../../common/adapters/ai/vision-provider.port';
import type { StoragePort } from '../../../../common/adapters/storage/storage.port';
import type { AiRepository } from '../../infrastructure/persistence/ai.repository';
import type { MemberAiLimitsService } from '../member-ai-limits.service';
import { ValidationError } from '../../../../common/errors';
import { AiFeature } from '../../../../common/enums';

const mockProvider = { chat: jest.fn() } as unknown as jest.Mocked<AiProviderPort>;
const mockVision = { analyseImage: jest.fn() } as unknown as jest.Mocked<VisionProviderPort>;
const mockRepo = { findMemberContext: jest.fn() } as unknown as jest.Mocked<AiRepository>;
const mockLimits = { run: jest.fn() } as unknown as jest.Mocked<MemberAiLimitsService>;
const mockStorage = {
  uploadImage: jest.fn(),
  deleteImage: jest.fn(),
  deleteImageByUrl: jest.fn(),
  deleteImagesByPrefix: jest.fn(),
  ownImageUrl: jest.fn(),
} as unknown as jest.Mocked<StoragePort>;

const ctx = { memberId: 'member-1', gymId: 'gym-1', organizationId: 'org-1', userId: 'user-1', timezone: 'Asia/Manila', memberStatus: 'ACTIVE' };
const ANSWER = JSON.stringify({ description: 'Adobo', calories: 600, proteinG: 35.5, carbsG: 40, fatG: 30, notes: 'ok' });
const OWN = 'https://res.cloudinary.com/demo/image/upload/v1/members/member-1/food-logs/a.jpg';

describe('AnalyseMealUseCase', () => {
  const useCase = new AnalyseMealUseCase(mockProvider, mockVision, mockRepo, mockLimits, mockStorage);

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    mockRepo.findMemberContext.mockResolvedValue(ctx as never);
    mockLimits.run.mockImplementation((_ctx, _feature, call) => call());
    mockVision.analyseImage.mockResolvedValue({ text: ANSWER, tokensUsed: 10 } as never);
    mockProvider.chat.mockResolvedValue({ text: ANSWER, tokensUsed: 10 } as never);
  });

  afterEach(() => jest.restoreAllMocks());

  it("analyses a photo from the member's own food-photo folder", async () => {
    mockStorage.ownImageUrl.mockReturnValue(OWN);

    const result = await useCase.execute('member-1', 'gym-1', { photoUrl: OWN });

    expect(mockStorage.ownImageUrl).toHaveBeenCalledWith(OWN, ['members/member-1/food-logs']);
    expect(mockLimits.run).toHaveBeenCalledWith(ctx, AiFeature.MEAL_PHOTO, expect.any(Function));
    expect(mockVision.analyseImage).toHaveBeenCalledWith(OWN, expect.any(String), expect.any(Number));
    expect(mockProvider.chat).not.toHaveBeenCalled();
    expect(result.calories).toBe(600);
  });

  it("sends the vision provider the standard URL of the member's own photo, not the client's string", async () => {
    mockStorage.ownImageUrl.mockReturnValue(OWN);

    await useCase.execute('member-1', 'gym-1', { photoUrl: `${OWN}?x=1` });

    expect(mockStorage.ownImageUrl).toHaveBeenCalledWith(`${OWN}?x=1`, ['members/member-1/food-logs']);
    expect(mockVision.analyseImage).toHaveBeenCalledWith(OWN, expect.any(String), expect.any(Number));
  });

  it('refuses any other photo with a 422 before downloading or spending AI quota', async () => {
    mockStorage.ownImageUrl.mockReturnValue(null);

    const run = useCase.execute('member-1', 'gym-1', { photoUrl: 'https://169.254.169.254/latest/meta-data' });

    await expect(run).rejects.toBeInstanceOf(ValidationError);
    await expect(run).rejects.toMatchObject({ code: 'FOOD_LOG_PHOTO_NOT_ALLOWED', statusCode: 422 });
    expect(mockLimits.run).not.toHaveBeenCalled();
    expect(mockVision.analyseImage).not.toHaveBeenCalled();
  });

  it('analyses a text description without checking storage', async () => {
    await useCase.execute('member-1', 'gym-1', { description: 'Chicken adobo and rice' });

    expect(mockStorage.ownImageUrl).not.toHaveBeenCalled();
    expect(mockLimits.run).toHaveBeenCalledWith(ctx, AiFeature.MEAL_TEXT, expect.any(Function));
    expect(mockProvider.chat).toHaveBeenCalled();
    expect(mockVision.analyseImage).not.toHaveBeenCalled();
  });
});
