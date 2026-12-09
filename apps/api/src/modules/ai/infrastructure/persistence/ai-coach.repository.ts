import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { localDayBounds } from '../../../../common/prisma/local-day-bounds';
import { localDate } from '../../../../common/time/local-date';
import { AiCoachRole, OverloadResult } from '../../../../common/enums';
import type { CoachContext } from '../../domain/coach-chat';
import { hasHealthDataConsent } from '../../../members/domain/health-data-consent';

const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_WORKOUTS = 5;
const RECENT_IMPROVEMENTS = 5;
const WORKOUT_WINDOW_DAYS = 30;
const WEIGHT_WINDOW_DAYS = 60;

const CONVERSATION_SELECT = { id: true, title: true, createdAt: true, lastMessageAt: true } as const;
const MESSAGE_SELECT = { id: true, role: true, content: true, createdAt: true } as const;

export interface CoachConversationRow {
  id: string;
  title: string;
  createdAt: Date;
  lastMessageAt: Date;
}

export interface CoachMessageRow {
  id: string;
  role: string;
  content: string;
  createdAt: Date;
}

/** Keyset position: rows strictly older than this (by time, then id). */
export interface PageCursor {
  at: Date;
  id: string;
}

export interface SaveExchangeInput {
  /** An existing chat (looked up with the member and gym), or a new one to create. */
  conversation: { id: string } | { gymId: string; memberId: string; title: string };
  memberId: string;
  gymId: string;
  user: { content: string; at: Date };
  assistant: { content: string; at: Date };
}

/** The member's AI coach chats. Every lookup is scoped by member and gym. */
@Injectable()
export class AiCoachRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listConversations(memberId: string, gymId: string, limit: number, before?: PageCursor): Promise<CoachConversationRow[]> {
    return this.prisma.aiCoachConversation.findMany({
      where: {
        memberId,
        gymId,
        ...(before
          ? { OR: [{ lastMessageAt: { lt: before.at } }, { lastMessageAt: before.at, id: { lt: before.id } }] }
          : {}),
      },
      orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
      take: limit,
      select: CONVERSATION_SELECT,
    });
  }

  findConversation(id: string, memberId: string, gymId: string): Promise<CoachConversationRow | null> {
    return this.prisma.aiCoachConversation.findFirst({ where: { id, memberId, gymId }, select: CONVERSATION_SELECT });
  }

  /** Newest first. */
  listMessages(conversationId: string, limit: number, before?: PageCursor): Promise<CoachMessageRow[]> {
    return this.prisma.aiCoachMessage.findMany({
      where: {
        conversationId,
        ...(before ? { OR: [{ createdAt: { lt: before.at } }, { createdAt: before.at, id: { lt: before.id } }] } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      select: MESSAGE_SELECT,
    });
  }

  /**
   * Stores the member's message and the coach's reply together, creating the chat on its first message.
   * Returns null when the chat was deleted while the coach was answering.
   */
  saveExchange(input: SaveExchangeInput): Promise<{ conversation: CoachConversationRow; messages: CoachMessageRow[] } | null> {
    return this.prisma.$transaction(async (tx) => {
      let conversationId: string;
      if ('id' in input.conversation) {
        const { count } = await tx.aiCoachConversation.updateMany({
          where: { id: input.conversation.id, memberId: input.memberId, gymId: input.gymId },
          data: { lastMessageAt: input.assistant.at, updatedAt: input.assistant.at },
        });
        if (count === 0) return null;
        conversationId = input.conversation.id;
      } else {
        const created = await tx.aiCoachConversation.create({
          data: {
            gymId: input.conversation.gymId,
            memberId: input.conversation.memberId,
            title: input.conversation.title,
            createdAt: input.user.at,
            updatedAt: input.assistant.at,
            lastMessageAt: input.assistant.at,
          },
          select: { id: true },
        });
        conversationId = created.id;
      }

      // Explicit times keep the order right: the member's message was sent before the reply came back.
      const userMessage = await tx.aiCoachMessage.create({
        data: { conversationId, role: AiCoachRole.USER, content: input.user.content, createdAt: input.user.at },
        select: MESSAGE_SELECT,
      });
      const assistantMessage = await tx.aiCoachMessage.create({
        data: { conversationId, role: AiCoachRole.ASSISTANT, content: input.assistant.content, createdAt: input.assistant.at },
        select: MESSAGE_SELECT,
      });
      const conversation = await tx.aiCoachConversation.findUniqueOrThrow({ where: { id: conversationId }, select: CONVERSATION_SELECT });
      return { conversation, messages: [userMessage, assistantMessage] };
    });
  }

  async renameConversation(id: string, memberId: string, gymId: string, title: string): Promise<CoachConversationRow | null> {
    const { count } = await this.prisma.aiCoachConversation.updateMany({
      where: { id, memberId, gymId },
      data: { title, updatedAt: new Date() },
    });
    return count === 0 ? null : this.findConversation(id, memberId, gymId);
  }

  /** Messages go with it (ON DELETE CASCADE). */
  async deleteConversation(id: string, memberId: string, gymId: string): Promise<boolean> {
    const { count } = await this.prisma.aiCoachConversation.deleteMany({ where: { id, memberId, gymId } });
    return count > 0;
  }

  /**
   * The member's own context for the coach, compact. Body metrics, injuries, targets and the weight
   * trend are loaded only with health data consent. Null when the member isn't in this gym.
   */
  async loadContext(memberId: string, gymId: string, timezone: string, now = new Date()): Promise<CoachContext | null> {
    const member = await this.prisma.gymMember.findFirst({
      where: { id: memberId, gymId },
      select: {
        profile: {
          select: {
            age: true,
            sex: true,
            heightCm: true,
            weightKg: true,
            targetWeightKg: true,
            fitnessGoal: true,
            activityLevel: true,
            daysPerWeek: true,
            experienceLevel: true,
            preferredStyle: true,
            dietType: true,
            injuries: true,
            allergies: true,
            allergyNote: true,
            unitSystem: true,
            healthCaution: true,
            healthDataConsentAt: true,
          },
        },
      },
    });
    if (!member) return null;
    const profile = member.profile;
    const consented = hasHealthDataConsent(profile);
    const today = localDate(now, timezone);
    const { start: dayStart, end: dayEnd } = await localDayBounds(this.prisma, today, timezone);
    const workoutsSince = new Date(now.getTime() - WORKOUT_WINDOW_DAYS * DAY_MS);

    const [food, sessionCount, sessions, improvements, plan, weights] = await Promise.all([
      this.prisma.memberFoodLog.aggregate({
        where: { memberId, loggedAt: { gte: dayStart, lt: dayEnd } },
        _sum: { calories: true, proteinG: true },
        _count: { _all: true },
      }),
      this.prisma.workoutSession.count({ where: { memberId, gymId, startedAt: { gte: workoutsSince } } }),
      this.prisma.workoutSession.findMany({
        where: { memberId, gymId, startedAt: { gte: workoutsSince } },
        orderBy: { startedAt: 'desc' },
        take: RECENT_WORKOUTS,
        select: { startedAt: true, workoutType: true, durationMinutes: true },
      }),
      this.prisma.workoutExerciseResult.findMany({
        where: { memberId, result: OverloadResult.IMPROVED, performedAt: { gte: workoutsSince } },
        orderBy: { performedAt: 'desc' },
        take: RECENT_IMPROVEMENTS,
        select: { performedAt: true, kind: true, previousValue: true, currentValue: true, exercise: { select: { name: true } } },
      }),
      consented
        ? this.prisma.memberFitnessPlan.findFirst({
            where: { memberId },
            orderBy: { createdAt: 'desc' },
            select: { targetKcal: true, proteinG: true, carbsG: true, fatG: true },
          })
        : Promise.resolve(null),
      consented
        ? this.prisma.memberWeightLog.findMany({
            where: { memberId, loggedAt: { gte: new Date(now.getTime() - WEIGHT_WINDOW_DAYS * DAY_MS) } },
            orderBy: { loggedAt: 'asc' },
            select: { weightKg: true, loggedAt: true },
          })
        : Promise.resolve([]),
    ]);

    const num = (v: { toString(): string } | null | undefined) => (v == null ? null : Number(v));
    const first = weights[0];
    const latest = weights[weights.length - 1];

    return {
      today,
      unitSystem: profile?.unitSystem ?? 'METRIC',
      fitnessGoal: profile?.fitnessGoal ?? null,
      experienceLevel: profile?.experienceLevel ?? null,
      activityLevel: profile?.activityLevel ?? null,
      preferredStyle: profile?.preferredStyle ?? null,
      daysPerWeek: profile?.daysPerWeek ?? null,
      dietType: profile?.dietType ?? 'NONE',
      allergies: profile?.allergies ?? [],
      allergyNote: profile?.allergyNote ?? null,
      health:
        consented && profile
          ? {
              age: profile.age,
              sex: profile.sex,
              heightCm: profile.heightCm,
              weightKg: num(profile.weightKg),
              targetWeightKg: num(profile.targetWeightKg),
              injuries: profile.injuries,
              healthCaution: profile.healthCaution,
              targets: plan ? { kcal: plan.targetKcal, proteinG: plan.proteinG, carbsG: plan.carbsG, fatG: plan.fatG } : null,
              weightTrend:
                first && latest
                  ? {
                      firstKg: Number(first.weightKg),
                      firstDate: localDate(first.loggedAt, timezone),
                      latestKg: Number(latest.weightKg),
                      latestDate: localDate(latest.loggedAt, timezone),
                      weighIns: weights.length,
                    }
                  : null,
            }
          : null,
      eatenToday: {
        kcal: food._sum.calories ?? 0,
        proteinG: Math.round(Number(food._sum.proteinG ?? 0)),
        meals: food._count._all,
      },
      workouts: {
        sessionsLast30Days: sessionCount,
        recent: sessions.map((s) => ({ date: localDate(s.startedAt, timezone), type: s.workoutType, minutes: s.durationMinutes })),
      },
      improvements: improvements.map((i) => ({
        date: localDate(i.performedAt, timezone),
        exercise: i.exercise.name,
        kind: i.kind,
        previous: num(i.previousValue),
        current: num(i.currentValue),
      })),
    };
  }
}
