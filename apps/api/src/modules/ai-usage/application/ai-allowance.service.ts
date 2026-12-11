import { Injectable, Logger } from '@nestjs/common';
import { ForbiddenError, TooManyRequestsError } from '../../../common/errors';
import { MemberAiErrorCode } from '../../../common/enums';
import { localDate } from '../../../common/time/local-date';
import { costUsdMicros } from '../../../common/adapters/ai/ai-pricing';
import type { AuthenticatedUser } from '../../../common/types/auth.types';
import { AiUsageRepository, type GymAiPlan } from '../infrastructure/ai-usage.repository';
import {
  ASSISTANT_FEATURE_KEY,
  MEMBER_FEATURE_KEYS,
  assistantDailyLimit,
  isPoolExhausted,
  poolStatus,
  type PoolStatus,
} from '../domain/ai-allowance';

export interface AssistantUsage {
  pool: PoolStatus;
  today: { used: number; limit: number };
}

/** A question reserved against the person's daily limit; completed or released after the call. */
export interface AssistantReservation {
  plan: GymAiPlan;
  id: string;
}

export interface AiCallUsage {
  model: string;
  inputTokens: number;
  outputTokens: number;
}

/**
 * Each gym's monthly AI allowance by plan (two pools: the staff assistant and members' AI),
 * plus the assistant's daily limit per person. AI is our cost, so checks fail closed: a gym
 * without an active subscription gets no AI.
 */
@Injectable()
export class AiAllowanceService {
  private readonly logger = new Logger(AiAllowanceService.name);

  constructor(private readonly repo: AiUsageRepository) {}

  /** Null when the gym can't use the assistant (no active subscription, or the plan doesn't include it). */
  async assistantUsage(gymId: string, caller: AuthenticatedUser): Promise<AssistantUsage | null> {
    const plan = await this.repo.findGymAiPlan(gymId);
    return plan?.assistantIncluded ? this.assistantUsageFor(plan, gymId, caller) : null;
  }

  private async assistantUsageFor(plan: GymAiPlan, gymId: string, caller: AuthenticatedUser): Promise<AssistantUsage> {
    const [used, usedToday] = await Promise.all([
      this.repo.sumCost(gymId, [ASSISTANT_FEATURE_KEY], plan.periodStart),
      this.repo.countToday(gymId, caller.sub, ASSISTANT_FEATURE_KEY, plan.timezone),
    ]);
    return {
      pool: poolStatus(used, plan.assistantCapUsdMicros, plan.periodEnd, plan.timezone),
      today: { used: usedToday, limit: assistantDailyLimit(caller) },
    };
  }

  async memberPool(gymId: string): Promise<PoolStatus | null> {
    const plan = await this.repo.findGymAiPlan(gymId);
    if (!plan) return null;
    const used = await this.repo.sumCost(gymId, MEMBER_FEATURE_KEYS, plan.periodStart);
    return poolStatus(used, plan.memberCapUsdMicros, plan.periodEnd, plan.timezone);
  }

  /**
   * Reserves one question for this person, or throws. 403 FEATURE_NOT_AVAILABLE when the plan has no
   * assistant; 429 AI_ALLOWANCE_EXCEEDED when the gym's monthly pool is used up; 429
   * AI_DAILY_LIMIT_REACHED for the person's daily questions. The daily count is reserved under a lock,
   * so parallel questions can't go past it. Finish with recordAssistant, or releaseAssistant when no
   * model call ran.
   */
  async reserveAssistant(gymId: string, caller: AuthenticatedUser): Promise<AssistantReservation> {
    const plan = await this.assertAssistantAvailable(gymId, caller);
    const limit = assistantDailyLimit(caller);
    const id = await this.repo.reserveDaily(
      { organizationId: plan.organizationId, gymId, userId: caller.sub },
      ASSISTANT_FEATURE_KEY,
      limit,
      plan.timezone,
    );
    if (!id) throw dailyLimitReached(limit);
    return { plan, id };
  }

  /** Releases a reservation that made no model call. */
  async releaseAssistant(reservation: AssistantReservation): Promise<void> {
    await this.repo.releaseReservation(reservation.id);
  }

  /**
   * Throws unless this person may ask the assistant now (see reserveAssistant, which also reserves).
   */
  async assertAssistantAvailable(gymId: string, caller: AuthenticatedUser): Promise<GymAiPlan> {
    const plan = await this.repo.findGymAiPlan(gymId);
    if (!plan || !plan.assistantIncluded) {
      throw new ForbiddenError("The AI assistant is not included in this gym's plan", 'FEATURE_NOT_AVAILABLE');
    }
    const usage = await this.assistantUsageFor(plan, gymId, caller);
    if (isPoolExhausted(usage.pool)) {
      this.logger.warn(`assistant allowance used up gym=${gymId} used=${usage.pool.usedUsdMicros} cap=${usage.pool.capUsdMicros}`);
      throw new TooManyRequestsError(
        `This month's AI assistant allowance is used up. It resets on ${localDate(plan.periodEnd, plan.timezone)}.`,
        'AI_ALLOWANCE_EXCEEDED',
      );
    }
    if (usage.today.used >= usage.today.limit) throw dailyLimitReached(usage.today.limit);
    return plan;
  }

  /** Throws 429 GYM_AI_ALLOWANCE_EXCEEDED when the gym's member AI pool is used up (or there is no plan). */
  async assertMemberPoolAvailable(gymId: string): Promise<void> {
    const plan = await this.repo.findGymAiPlan(gymId);
    if (!plan) {
      throw new TooManyRequestsError("Your gym's AI features aren't available right now.", MemberAiErrorCode.GYM_AI_ALLOWANCE_EXCEEDED);
    }
    const used = await this.repo.sumCost(gymId, MEMBER_FEATURE_KEYS, plan.periodStart);
    const pool = poolStatus(used, plan.memberCapUsdMicros, plan.periodEnd, plan.timezone);
    if (isPoolExhausted(pool)) {
      this.logger.warn(`member AI allowance used up gym=${gymId} used=${pool.usedUsdMicros} cap=${pool.capUsdMicros}`);
      throw new TooManyRequestsError(
        "Your gym's AI features are paused for this month.",
        MemberAiErrorCode.GYM_AI_ALLOWANCE_EXCEEDED,
        { resetsAt: plan.periodEnd.toISOString() },
      );
    }
  }

  /** Records one reserved assistant question (all of its model steps) with its cost. */
  async recordAssistant(reservation: AssistantReservation, gymId: string, userId: string, usage: AiCallUsage): Promise<void> {
    const cost = costUsdMicros(usage.model, usage.inputTokens, usage.outputTokens);
    await this.repo.completeReservation(reservation.id, { ...usage, costUsdMicros: cost });
    this.logger.log(`assistant usage gym=${gymId} user=${userId} model=${usage.model} in=${usage.inputTokens} out=${usage.outputTokens} costMicros=${cost}`);
  }
}

function dailyLimitReached(limit: number): TooManyRequestsError {
  return new TooManyRequestsError(
    `You've asked ${limit} questions today. The assistant is available again tomorrow.`,
    'AI_DAILY_LIMIT_REACHED',
  );
}
