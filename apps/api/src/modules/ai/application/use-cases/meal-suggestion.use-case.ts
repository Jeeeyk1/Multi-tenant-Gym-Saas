import { Inject, Injectable } from '@nestjs/common';
import { AI_PROVIDER_PORT, type AiProviderPort } from '../../../../common/adapters/ai/ai-provider.port';
import { MemberAiLimitsService } from '../member-ai-limits.service';
import { parseAiJson } from '../parse-ai-json';
import { AiRepository, type MemberContext, type PlanTargets } from '../../infrastructure/persistence/ai.repository';
import { NotFoundError, ValidationError } from '../../../../common/errors';
import { AiFeature, DietType, FitnessGoal, MealPlanMode, MealStyle } from '../../../../common/enums';
import { DIET_RULES } from '../../domain/diet-rules';
import { allergyRule } from '../../domain/allergy-rules';

const MAX_TOKENS = 1500;
// Below this a full day of eating isn't a safe target.
const MIN_FULL_DAY_KCAL = 800;

export interface MealPlanParams {
  mode: MealPlanMode;
  targetCalories?: number;
  mealCount?: number;
  targetProteinG?: number;
  style?: MealStyle;
}

const STYLE_HINT: Record<MealStyle, string> = {
  [MealStyle.QUICK]: 'Quick to prepare: 15 minutes or less, few ingredients, or easy to buy ready-made.',
  [MealStyle.BUDGET]: 'Budget-friendly: affordable, common ingredients from a local market or carinderia.',
  [MealStyle.HIGH_PROTEIN]: 'Extra high in protein; lean protein is the centre of every meal.',
  [MealStyle.LIGHT]: 'Light and not heavy: more vegetables, less oil and fewer heavy carbs.',
};

@Injectable()
export class MealSuggestionUseCase {
  constructor(
    @Inject(AI_PROVIDER_PORT) private readonly aiProvider: AiProviderPort,
    private readonly aiRepository: AiRepository,
    private readonly limits: MemberAiLimitsService,
  ) {}

  /**
   * Without health data consent the plan still works: the goal, activity level, diet, style and any targets
   * the member typed are enough for a meal plan, so it's built from those alone (`healthDataUsed: false`).
   */
  async execute(
    memberId: string,
    gymId: string,
    params: MealPlanParams,
  ): Promise<{ suggestion: string; healthDataUsed: boolean }> {
    const ctx = await this.aiRepository.findMemberContext(memberId, gymId);
    if (!ctx) throw new NotFoundError('Member not found', 'MEMBER_NOT_FOUND');
    if (params.mode === MealPlanMode.FULL_DAY && params.targetCalories !== undefined && params.targetCalories < MIN_FULL_DAY_KCAL) {
      throw new ValidationError(`A full day needs at least ${MIN_FULL_DAY_KCAL} kcal`, 'TARGET_CALORIES_TOO_LOW');
    }

    // The saved plan's targets come from the member's body data, so they're used only with consent.
    const plan = ctx.healthDataConsent ? await this.aiRepository.findActivePlanTargets(memberId) : null;
    const eatenToday =
      plan && params.mode === MealPlanMode.SINGLE_MEAL
        ? await this.aiRepository.sumFoodToday(memberId, ctx.timezone)
        : null;
    const prompt = buildMealPrompt(ctx, params, defaultMealTargets(params, plan, eatenToday));
    const { text } = await this.limits.run(ctx, AiFeature.MEAL_SUGGESTION, () =>
      this.aiProvider.chat(prompt, MAX_TOKENS),
    );

    const suggestion = JSON.stringify(parseAiJson(text));

    // Persist so the plan survives app navigation/reopen instead of living only
    // in mobile component state (mirrors saveWorkoutPlan).
    await this.aiRepository.saveMealPlan(memberId, gymId, suggestion);

    return { suggestion, healthDataUsed: ctx.healthDataConsent };
  }
}


// A single meal never aims below this, or above this share of the day.
const MIN_MEAL_KCAL = 200;
const MIN_MEAL_PROTEIN_G = 15;
const MAX_MEAL_SHARE = 0.4;

/**
 * Targets to use when the request gives none, from the member's saved plan:
 * - FULL_DAY: the plan's daily targets.
 * - SINGLE_MEAL: what is left of today, kept between a small meal and 40% of the day,
 *   so a "meal idea" fits the rest of the member's day.
 * Explicit request values always win; with no plan the model estimates.
 */
export function defaultMealTargets(
  params: MealPlanParams,
  plan: PlanTargets | null,
  eatenToday: { kcal: number; proteinG: number } | null,
): { kcal?: number; proteinG?: number } {
  const clamp = (n: number, min: number, max: number) => Math.round(Math.min(Math.max(n, min), max));
  let kcal: number | undefined;
  let proteinG: number | undefined;
  if (plan && params.mode === MealPlanMode.FULL_DAY) {
    kcal = plan.kcal;
    proteinG = plan.proteinG;
  } else if (plan) {
    const eaten = eatenToday ?? { kcal: 0, proteinG: 0 };
    kcal = clamp(plan.kcal - eaten.kcal, MIN_MEAL_KCAL, plan.kcal * MAX_MEAL_SHARE);
    proteinG = clamp(plan.proteinG - eaten.proteinG, MIN_MEAL_PROTEIN_G, plan.proteinG * MAX_MEAL_SHARE);
  }
  return {
    kcal: params.targetCalories ?? kcal,
    proteinG: params.targetProteinG ?? proteinG,
  };
}

/** Age and body measurements with health data consent; otherwise a line saying they aren't shared. */
function bodyLines(ctx: MemberContext): string {
  if (!ctx.healthDataConsent) {
    return "- Age and body measurements: not shared by the member. Don't guess them; keep portions moderate.";
  }
  return [
    `- Age: ${ctx.age ?? 'unknown'}`,
    `- Weight: ${ctx.weightKg ? `${ctx.weightKg} kg` : 'unknown'}`,
    `- Height: ${ctx.heightCm ? `${ctx.heightCm} cm` : 'unknown'}`,
  ].join('\n');
}

// The member's name is deliberately not sent to the AI provider: it adds nothing to the plan.
function buildMealPrompt(
  ctx: MemberContext,
  params: MealPlanParams,
  targets: { kcal?: number; proteinG?: number },
): string {
  const goal = ctx.fitnessGoal ?? FitnessGoal.GET_FIT;
  const level = ctx.activityLevel ?? 'MODERATE';
  const dietRule = DIET_RULES[ctx.dietType as DietType] ?? null;
  const allergies = allergyRule(ctx.allergies, ctx.allergyNote);

  const calorieHint =
    goal === FitnessGoal.LOSE_WEIGHT
      ? 'calorie deficit (focus on lean protein and vegetables)'
      : goal === FitnessGoal.BUILD_MUSCLE
        ? 'calorie surplus with high protein intake'
        : 'balanced macros for performance and recovery';

  const isFullDay = params.mode === MealPlanMode.FULL_DAY;
  const mealCount = params.mealCount ?? 3;

  const targetCalories = targets.kcal;
  const targetProteinG = targets.proteinG;

  const requestLines: string[] = [];
  if (targetCalories) {
    requestLines.push(`- Target calories: ${targetCalories} kcal (${isFullDay ? 'for the whole day' : 'for this one meal'})`);
  } else if (ctx.healthDataConsent) {
    requestLines.push(`- Target calories: estimate an appropriate amount from the profile and goal`);
  } else {
    requestLines.push(`- Target calories: use a moderate, typical amount for an adult with this goal and activity level`);
  }
  if (targetProteinG != null) {
    requestLines.push(`- Target protein: ~${targetProteinG} g (${isFullDay ? 'for the whole day' : 'for this one meal'})`);
  }
  if (isFullDay) {
    requestLines.push(`- Split the day into exactly ${mealCount} meals`);
  }

  const task = isFullDay
    ? `Build a full-day meal plan split into exactly ${mealCount} meals.`
    : `Suggest a single meal (one sitting) for right now.`;

  const mealsSchemaNote = isFullDay
    ? `"meals" must contain exactly ${mealCount} entries covering the day.`
    : `"meals" must contain exactly 1 entry (the single meal).`;

  return `You are a sports nutritionist at a gym. ${task} Personalise it for this member.

Member profile:
${bodyLines(ctx)}
- Goal: ${goal.replace(/_/g, ' ')}
- Activity level: ${level.replace(/_/g, ' ')}
- Gym sessions in last 30 days: ${ctx.recentCheckInsCount}
- Diet: ${dietRule ?? 'no restrictions'}
- Allergies: ${allergies ? 'see the rules below' : 'none on file'}

Request:
${requestLines.join('\n')}
- Emphasis: ${calorieHint}${params.style ? `\n- Style: ${STYLE_HINT[params.style]}` : ''}

Return ONLY a valid JSON object — no markdown, no extra text, just the JSON.

Schema:
{
  "mode": "${params.mode}",
  "title": "<short title, e.g. 'Full day plan' or 'High-protein lunch'>",
  "targetCalories": <number>,
  "totalCalories": <sum of meal calories>,
  "totalProteinG": <sum of meal protein>,
  "meals": [
    {
      "name": "<meal name, e.g. Breakfast>",
      "calories": <number>,
      "proteinG": <number>,
      "carbsG": <number>,
      "fatG": <number>,
      "items": ["<food item with portion>", "<food item with portion>"]
    }
  ],
  "tips": ["<short practical tip>", "<short practical tip>"]
}

Rules:
- ${mealsSchemaNote}
- Use realistic Filipino-friendly foods and portions where sensible.${dietRule ? `\n- Every item must follow the diet: ${dietRule}` : ''}${allergies ? `\n- ${allergies}` : ''}
- Keep each tip under 15 words. Provide 2-3 tips.
- All macro numbers are grams, calories are kcal, integers only.`;
}
