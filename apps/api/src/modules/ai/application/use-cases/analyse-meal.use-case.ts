import { Inject, Injectable, Logger } from '@nestjs/common';
import { AI_PROVIDER_PORT, type AiProviderPort } from '../../../../common/adapters/ai/ai-provider.port';
import { VISION_PROVIDER_PORT, type VisionProviderPort } from '../../../../common/adapters/ai/vision-provider.port';
import { STORAGE_PORT, type StoragePort } from '../../../../common/adapters/storage/storage.port';
import { ownFoodPhotoUrl } from '../food-photo';
import { MemberAiLimitsService } from '../member-ai-limits.service';
import { parseAiJson } from '../parse-ai-json';
import { AiRepository } from '../../infrastructure/persistence/ai.repository';
import { AiFeature } from '../../../../common/enums';
import { AiResponseError, NotFoundError } from '../../../../common/errors';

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
  private readonly logger = new Logger(AnalyseMealUseCase.name);

  constructor(
    @Inject(AI_PROVIDER_PORT) private readonly aiProvider: AiProviderPort,
    @Inject(VISION_PROVIDER_PORT) private readonly visionProvider: VisionProviderPort,
    private readonly aiRepository: AiRepository,
    private readonly limits: MemberAiLimitsService,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
  ) {}

  async execute(
    memberId: string,
    gymId: string,
    options: { description?: string; photoUrl?: string },
  ): Promise<MealAnalysis> {
    const ctx = await this.aiRepository.findMemberContext(memberId, gymId);
    if (!ctx) throw new NotFoundError('Member not found', 'MEMBER_NOT_FOUND');
    // Only the member's own upload: the vision provider fetches this URL, on the gym's AI quota.
    const photoUrl = options.photoUrl ? ownFoodPhotoUrl(this.storage, this.logger, options.photoUrl, { memberId, gymId }) : null;
    const feature = photoUrl ? AiFeature.MEAL_PHOTO : AiFeature.MEAL_TEXT;

    let rawText: string;

    if (photoUrl) {
      const prompt = `You are a nutrition expert. Analyse this food photo and estimate its nutritional content.${
        options.description ? `\n\nAdditional context from the user: "${options.description}"` : ''
      }

Return ONLY valid JSON (no markdown, no explanation) in this exact shape:
${JSON_SHAPE}`;

      const res = await this.limits.run(ctx, feature, () =>
        this.visionProvider.analyseImage(photoUrl, prompt, VISION_MAX_TOKENS),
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
