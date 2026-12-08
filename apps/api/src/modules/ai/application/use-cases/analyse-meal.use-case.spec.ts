import { AnalyseMealUseCase } from './analyse-meal.use-case';
import type { AiProviderPort } from '../../../../common/adapters/ai/ai-provider.port';
import type { VisionProviderPort } from '../../../../common/adapters/ai/vision-provider.port';
import type { StoragePort } from '../../../../common/adapters/storage/storage.port';
import type { AiRepository } from '../../infrastructure/persistence/ai.repository';
import type { MemberAiLimitsService } from '../member-ai-limits.service';
import { ValidationError } from '../../../../common/errors';
import { AiFeature } from '../../../../common/enums';

const mockText = { chat: jest.fn() } as unknown as jest.Mocked<AiProviderPort>;
const mockVision = { analyseImage: jest.fn() } as unknown as jest.Mocked<VisionProviderPort>;
const mockStorage = {
  uploadImage: jest.fn(),
  deleteImage: jest.fn(),
  deleteImageByUrl: jest.fn(),
  isOwnImageUrl: jest.fn(),
} as unknown as jest.Mocked<StoragePort>;
const mockRepo = { findMemberContext: jest.fn() } as unknown as jest.Mocked<AiRepository>;
const mockLimits = { run: jest.fn() } as unknown as jest.Mocked<MemberAiLimitsService>;

const ctx = { memberId: 'member-1', gymId: 'gym-1', organizationId: 'org-1', userId: 'user-1', timezone: 'Asia/Manila' };
const reply = JSON.stringify({ description: 'Rice and chicken', calories: 550, proteinG: 35, carbsG: 60, fatG: 12, notes: 'ok' });
const photoUrl = 'https://res.cloudinary.com/fitops/image/upload/v1/members/member-1/food-logs/a.jpg';

describe('AnalyseMealUseCase', () => {
  let useCase: AnalyseMealUseCase;

  beforeEach(() => {
    jest.resetAllMocks();
    mockRepo.findMemberContext.mockResolvedValue(ctx as never);
    mockLimits.run.mockImplementation((_ctx, _feature, call) => call());
    mockVision.analyseImage.mockResolvedValue({ text: reply, tokensUsed: 10 } as never);
    mockText.chat.mockResolvedValue({ text: reply, tokensUsed: 10 } as never);
    useCase = new AnalyseMealUseCase(mockText, mockVision, mockStorage, mockRepo, mockLimits);
  });

  it("analyses a photo from the member's own food-photo folder", async () => {
    mockStorage.isOwnImageUrl.mockReturnValue(true);

    const result = await useCase.execute('member-1', 'gym-1', { photoUrl });

    expect(mockStorage.isOwnImageUrl).toHaveBeenCalledWith(photoUrl, ['members/member-1/food-logs']);
    expect(mockLimits.run).toHaveBeenCalledWith(ctx, AiFeature.MEAL_PHOTO, expect.any(Function));
    expect(mockVision.analyseImage).toHaveBeenCalledWith(photoUrl, expect.any(String), expect.any(Number));
    expect(result.calories).toBe(550);
  });

  it('rejects any other URL before downloading or using the AI allowance', async () => {
    mockStorage.isOwnImageUrl.mockReturnValue(false);

    await expect(
      useCase.execute('member-1', 'gym-1', { photoUrl: 'https://169.254.169.254/latest/meta-data' }),
    ).rejects.toThrow(ValidationError);
    expect(mockRepo.findMemberContext).not.toHaveBeenCalled();
    expect(mockLimits.run).not.toHaveBeenCalled();
    expect(mockVision.analyseImage).not.toHaveBeenCalled();
  });

  it('does not check a URL for a text-only analysis', async () => {
    await useCase.execute('member-1', 'gym-1', { description: 'rice and chicken' });

    expect(mockStorage.isOwnImageUrl).not.toHaveBeenCalled();
    expect(mockLimits.run).toHaveBeenCalledWith(ctx, AiFeature.MEAL_TEXT, expect.any(Function));
  });
});
