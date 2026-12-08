import { Inject, Injectable } from '@nestjs/common';
import { AI_PROVIDER_PORT, type AiProviderPort } from '../../../../common/adapters/ai/ai-provider.port';
import { VISION_PROVIDER_PORT, type VisionProviderPort } from '../../../../common/adapters/ai/vision-provider.port';
import { STORAGE_PORT, type StoragePort } from '../../../../common/adapters/storage/storage.port';
import { foodPhotoFolder } from './upload-food-photo.use-case';
import { MemberAiLimitsService } from '../member-ai-limits.service';
import { parseAiJson } from '../parse-ai-json';
import { AiRepository } from '../../infrastructure/persistence/ai.repository';
import { AiFeature } from '../../../../common/enums';
import { AiResponseError, NotFoundError, ValidationError } from '../../../../common/errors';

const TEXT_MAX_TOKENS = 512;
const VISION_MAX_TOKENS = 768;

export interface MealAnalysis {
  description: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  notes: string;
}

const JSON_SHAPE = `{
  "description": "<brief description of the meal>",
  "calories": <integer>,
  "proteinG": <number with 1 decimal>,
  "carbsG": <number with 1 decimal>,
  "fatG": <number with 1 decimal>,
  "notes": "<one short observation or tip about this meal>"
}`;

@Injectable()
export class AnalyseMealUseCase {
  constructor(
    @Inject(AI_PROVIDER_PORT) private readonly aiProvider: AiProviderPort,
    @Inject(VISION_PROVIDER_PORT) private readonly visionProvider: VisionProviderPort,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    private readonly aiRepository: AiRepository,
    private readonly limits: MemberAiLimitsService,
  ) {}

  async execute(
    memberId: string,
    gymId: string,
    options: { description?: string; photoUrl?: string },
  ): Promise<MealAnalysis> {
    // The server downloads this URL, so it must be a photo this member uploaded through
    // POST .../ai/food-photo (our Cloudinary account, their folder). Checked before any AI allowance is used.
    if (options.photoUrl && !this.storage.isOwnImageUrl(options.photoUrl, [foodPhotoFolder(memberId)])) {
      throw new ValidationError('Upload the photo first, then analyse it.', 'INVALID_PHOTO_URL');
    }

    const ctx = await this.aiRepository.findMemberContext(memberId, gymId);
    if (!ctx) throw new NotFoundError('Member not found', 'MEMBER_NOT_FOUND');
    const feature = options.photoUrl ? AiFeature.MEAL_PHOTO : AiFeature.MEAL_TEXT;

    let rawText: string;

    if (options.photoUrl) {
      const prompt = `You are a nutrition expert. Analyse this food photo and estimate its nutritional content.${
        options.description ? `\n\nAdditional context from the user: "${options.description}"` : ''
      }

Return ONLY valid JSON (no markdown, no explanation) in this exact shape:
${JSON_SHAPE}`;

      const res = await this.limits.run(ctx, feature, () =>
        this.visionProvider.analyseImage(options.photoUrl!, prompt, VISION_MAX_TOKENS),
      );
      rawText = res.text;
    } else {
      const prompt = `Analyse this meal and estimate its nutritional content.

Meal: "${options.description ?? ''}"

Return ONLY valid JSON (no markdown, no explanation) in this exact shape:
${JSON_SHAPE}`;

      const res = await this.limits.run(ctx, feature, () => this.aiProvider.chat(prompt, TEXT_MAX_TOKENS));
      rawText = res.text;
    }

    const analysis = parseAiJson<MealAnalysis>(rawText);
    // Every number must be present: the app saves them straight into the food log.
    const numbers = [analysis.calories, analysis.proteinG, analysis.carbsG, analysis.fatG];
    if (!numbers.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)) {
      throw new AiResponseError();
    }
    return analysis;
  }
}
