import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { localMonthBoundsSql } from '../../../../common/prisma/local-day-bounds';
import { OverloadResult } from '../../../../common/enums';
import type { MuscleGroup, OverloadKind } from '../../../../common/enums';

export interface LoggedSetInput {
  reps: number | null;
  durationSeconds: number | null;
  weightKg: number | null;
}

export interface LoggedExerciseInput {
  exerciseId: string;
  sets: LoggedSetInput[];
}

export interface ExerciseResultInput {
  exerciseId: string;
  /** Where the exercise first appears in the session. */
  exercisePosition: number;
  muscleGroup: MuscleGroup | null;
  result: OverloadResult;
  kind: OverloadKind | null;
  previousValue: number | null;
  currentValue: number | null;
}

export interface RoutineExerciseInput {
  exerciseId: string;
  restSeconds: number;
  targetSets: number | null;
}

const SESSION_SELECT = {
  id: true,
  workoutType: true,
  startedAt: true,
  endedAt: true,
  durationMinutes: true,
  caloriesBurned: true,
  avgHeartRate: true,
  source: true,
  routineId: true,
  createdAt: true,
} satisfies Prisma.WorkoutSessionSelect;

const SET_SELECT = {
  exerciseId: true,
  exercisePosition: true,
  setNumber: true,
  reps: true,
  durationSeconds: true,
  weightKg: true,
} satisfies Prisma.WorkoutSetSelect;

const RESULT_SELECT = {
  exerciseId: true,
  exercisePosition: true,
  result: true,
  kind: true,
  previousValue: true,
  currentValue: true,
} satisfies Prisma.WorkoutExerciseResultSelect;

const ROUTINE_SELECT = {
  id: true,
  name: true,
  createdAt: true,
  updatedAt: true,
  exercises: {
    orderBy: { position: 'asc' },
    select: { exerciseId: true, position: true, restSeconds: true, targetSets: true },
  },
} satisfies Prisma.WorkoutRoutineSelect;

export interface CalendarDayRow {
  date: string;
  sessions: number;
  minutes: number;
  improvedExercises: number;
  /** startedAt is an ISO string (from json_agg); localTime is HH:MM in the gym's timezone, for display. */
  sessionList: { id: string; workoutType: string; startedAt: string; localTime: string; durationMinutes: number }[];
}

export type SetRow = Prisma.WorkoutSetGetPayload<{ select: typeof SET_SELECT }>;
export type ResultRow = Prisma.WorkoutExerciseResultGetPayload<{ select: typeof RESULT_SELECT }>;
export type RoutineRow = Prisma.WorkoutRoutineGetPayload<{ select: typeof ROUTINE_SELECT }>;

export interface LogSessionInput {
  memberId: string;
  gymId: string;
  workoutType: string;
  startedAt: Date;
  endedAt: Date;
  durationMinutes: number;
  caloriesBurned?: number;
  avgHeartRate?: number;
  notes?: string;
  routineId?: string;
  clientSessionId?: string;
  exercises?: LoggedExerciseInput[];
  /** Progressive-overload result per exercise, saved with the session. */
  results?: ExerciseResultInput[];
}

@Injectable()
export class WorkoutsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findMemberByUserId(gymId: string, userId: string) {
    return this.prisma.gymMember.findUnique({
      where: { gymId_userId: { gymId, userId } },
      select: { id: true, status: true },
    });
  }

  /**
   * Saves the session and its sets together: a workout is never stored half-logged.
   * Returns null when the member already has a session with this clientSessionId (a concurrent retry won).
   */
  async logSession(input: LogSessionInput) {
    try {
      return await this.saveSession(input);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002' && input.clientSessionId) return null;
      throw err;
    }
  }

  findSessionResults(sessionId: string): Promise<ResultRow[]> {
    return this.prisma.workoutExerciseResult.findMany({
      where: { sessionId },
      orderBy: { exercisePosition: 'asc' },
      select: RESULT_SELECT,
    });
  }

  findSessionByClientId(memberId: string, clientSessionId: string) {
    return this.prisma.workoutSession.findFirst({ where: { memberId, clientSessionId }, select: SESSION_SELECT });
  }

  private saveSession(input: LogSessionInput) {
    return this.prisma.$transaction(async (tx) => {
      const session = await tx.workoutSession.create({
        data: {
          memberId: input.memberId,
          gymId: input.gymId,
          workoutType: input.workoutType,
          startedAt: input.startedAt,
          endedAt: input.endedAt,
          durationMinutes: input.durationMinutes,
          caloriesBurned: input.caloriesBurned ?? null,
          avgHeartRate: input.avgHeartRate ?? null,
          notes: input.notes ?? null,
          routineId: input.routineId ?? null,
          clientSessionId: input.clientSessionId ?? null,
          source: 'manual',
        },
        select: SESSION_SELECT,
      });

      const sets = (input.exercises ?? []).flatMap((exercise, exercisePosition) =>
        exercise.sets.map((set, i) => ({
          sessionId: session.id,
          memberId: input.memberId,
          exerciseId: exercise.exerciseId,
          exercisePosition,
          setNumber: i + 1,
          reps: set.reps,
          durationSeconds: set.durationSeconds,
          weightKg: set.weightKg,
        })),
      );
      if (sets.length) await tx.workoutSet.createMany({ data: sets });

      const results = (input.results ?? []).map((r) => ({
        ...r,
        sessionId: session.id,
        memberId: input.memberId,
        performedAt: input.startedAt,
      }));
      if (results.length) await tx.workoutExerciseResult.createMany({ data: results });

      return session;
    });
  }

  findSession(sessionId: string, memberId: string) {
    return this.prisma.workoutSession.findFirst({
      where: { id: sessionId, memberId },
      select: {
        ...SESSION_SELECT,
        routine: { select: { name: true } },
        results: { orderBy: { exercisePosition: 'asc' }, select: RESULT_SELECT },
        sets: { orderBy: [{ exercisePosition: 'asc' }, { setNumber: 'asc' }], select: SET_SELECT },
      },
    });
  }

  /**
   * For each exercise, the sets from the most recent session (by when it was done) in which the member did it.
   * `before` limits it to sessions started earlier, so a workout saved late is compared with the one before it.
   * One DISTINCT ON query finds the latest session per exercise, so this stays cheap as history grows.
   */
  async findLastSets(
    memberId: string,
    exerciseIds: string[],
    before?: Date,
  ): Promise<{ exerciseId: string; performedAt: Date; sets: SetRow[] }[]> {
    if (exerciseIds.length === 0) return [];
    const latest = await this.prisma.$queryRaw<{ exerciseId: string; sessionId: string; startedAt: Date }[]>`
      SELECT DISTINCT ON (ws.exercise_id)
             ws.exercise_id AS "exerciseId", ws.session_id AS "sessionId", s.started_at AS "startedAt"
      FROM workout_sets ws
      JOIN workout_sessions s ON s.id = ws.session_id
      WHERE ws.member_id = ${memberId}::uuid
        AND ws.exercise_id = ANY(${exerciseIds}::uuid[])
        ${before ? Prisma.sql`AND s.started_at < ${before}` : Prisma.empty}
      ORDER BY ws.exercise_id, s.started_at DESC, s.id DESC`;
    if (latest.length === 0) return [];

    const sets = await this.prisma.workoutSet.findMany({
      where: { OR: latest.map((l) => ({ sessionId: l.sessionId, exerciseId: l.exerciseId })) },
      orderBy: [{ exercisePosition: 'asc' }, { setNumber: 'asc' }],
      select: { ...SET_SELECT, sessionId: true },
    });
    return latest.map((l) => ({
      exerciseId: l.exerciseId,
      performedAt: l.startedAt,
      sets: sets.filter((set) => set.sessionId === l.sessionId && set.exerciseId === l.exerciseId),
    }));
  }

  async findGymTimezone(gymId: string): Promise<string | null> {
    const gym = await this.prisma.gym.findUnique({ where: { id: gymId }, select: { timezone: true } });
    return gym?.timezone ?? null;
  }

  /**
   * Per local day (YYYY-MM-DD in `timeZone`) of `month`: sessions started, minutes trained, exercises that beat
   * last time, and the day's sessions (oldest first) so a client can list them without knowing the gym's timezone.
   * Days without a session are absent.
   */
  summarizeSessionsByDay(
    memberId: string,
    month: string,
    timeZone: string,
  ): Promise<CalendarDayRow[]> {
    const { start, end } = localMonthBoundsSql(month, timeZone);
    return this.prisma.$queryRaw`
      SELECT to_char(s.started_at AT TIME ZONE ${timeZone}, 'YYYY-MM-DD') AS "date",
             COUNT(*)::int                                               AS "sessions",
             COALESCE(SUM(s.duration_minutes), 0)::int                   AS "minutes",
             COALESCE(SUM(r.improved), 0)::int                           AS "improvedExercises",
             json_agg(
               json_build_object(
                 'id', s.id,
                 'workoutType', s.workout_type,
                 'startedAt', s.started_at,
                 'localTime', to_char(s.started_at AT TIME ZONE ${timeZone}, 'HH24:MI'),
                 'durationMinutes', s.duration_minutes
               ) ORDER BY s.started_at
             )                                                           AS "sessionList"
      FROM workout_sessions s
      LEFT JOIN (
        -- performed_at is the session's start, so this reads only the month's results.
        SELECT session_id, COUNT(*) AS improved
        FROM workout_exercise_results
        WHERE member_id = ${memberId}::uuid AND result = ${OverloadResult.IMPROVED}
          AND performed_at >= ${start} AND performed_at < ${end}
        GROUP BY session_id
      ) r ON r.session_id = s.id
      WHERE s.member_id = ${memberId}::uuid AND s.started_at >= ${start} AND s.started_at < ${end}
      GROUP BY 1
      ORDER BY 1`;
  }

  // --- Deload weeks -----------------------------------------------------------------------

  /** Mondays (YYYY-MM-DD) of the member's deload weeks from `from` to `to`, inclusive. */
  async listDeloadWeeks(memberId: string, from: string, to: string): Promise<string[]> {
    const rows = await this.prisma.memberDeloadWeek.findMany({
      where: { memberId, weekStart: { gte: asDate(from), lte: asDate(to) } },
      orderBy: { weekStart: 'asc' },
      select: { weekStart: true },
    });
    return rows.map((r) => asIso(r.weekStart));
  }

  /**
   * Adds a deload week if `allowed` accepts the member's deload weeks in `window`. Runs under a per-member advisory
   * lock so concurrent requests can't both pass the check. Idempotent: an existing week stays one row.
   */
  addDeloadWeekIfAllowed(
    gymId: string,
    memberId: string,
    monday: string,
    window: { from: string; to: string },
    allowed: (nearby: string[]) => boolean,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`deload:${memberId}`}))`;
      const rows = await tx.memberDeloadWeek.findMany({
        where: { memberId, weekStart: { gte: asDate(window.from), lte: asDate(window.to) } },
        select: { weekStart: true },
      });
      if (!allowed(rows.map((r) => asIso(r.weekStart)))) return false;
      await tx.memberDeloadWeek.createMany({ data: [{ gymId, memberId, weekStart: asDate(monday) }], skipDuplicates: true });
      return true;
    });
  }

  async removeDeloadWeek(memberId: string, monday: string): Promise<boolean> {
    const { count } = await this.prisma.memberDeloadWeek.deleteMany({
      where: { memberId, weekStart: asDate(monday) },
    });
    return count > 0;
  }

  // --- Routines ---------------------------------------------------------------------------

  listRoutines(memberId: string): Promise<RoutineRow[]> {
    return this.prisma.workoutRoutine.findMany({
      where: { memberId },
      orderBy: { updatedAt: 'desc' },
      select: ROUTINE_SELECT,
    });
  }

  countRoutines(memberId: string) {
    return this.prisma.workoutRoutine.count({ where: { memberId } });
  }

  findRoutine(routineId: string, memberId: string): Promise<RoutineRow | null> {
    return this.prisma.workoutRoutine.findFirst({ where: { id: routineId, memberId }, select: ROUTINE_SELECT });
  }

  createRoutine(input: { gymId: string; memberId: string; name: string; exercises: RoutineExerciseInput[] }): Promise<RoutineRow> {
    return this.prisma.workoutRoutine.create({
      data: {
        gymId: input.gymId,
        memberId: input.memberId,
        name: input.name,
        exercises: { create: input.exercises.map((e, position) => ({ ...e, position })) },
      },
      select: ROUTINE_SELECT,
    });
  }

  /** Replaces the name and the whole exercise list. */
  updateRoutine(routineId: string, input: { name: string; exercises: RoutineExerciseInput[] }): Promise<RoutineRow> {
    return this.prisma.$transaction(async (tx) => {
      await tx.workoutRoutineExercise.deleteMany({ where: { routineId } });
      return tx.workoutRoutine.update({
        where: { id: routineId },
        data: {
          name: input.name,
          updatedAt: new Date(),
          exercises: { create: input.exercises.map((e, position) => ({ ...e, position })) },
        },
        select: ROUTINE_SELECT,
      });
    });
  }

  deleteRoutine(routineId: string) {
    return this.prisma.workoutRoutine.delete({ where: { id: routineId } });
  }

  listSessions(memberId: string, skip: number, take: number) {
    return this.prisma.workoutSession.findMany({
      where: { memberId },
      orderBy: { startedAt: 'desc' },
      skip,
      take,
      select: SESSION_SELECT,
    });
  }

  countSessions(memberId: string) {
    return this.prisma.workoutSession.count({ where: { memberId } });
  }

  /** Totals across every session, plus the workout type logged most often (null with no sessions). */
  async summarizeSessions(memberId: string) {
    const [totals, topType] = await Promise.all([
      this.prisma.workoutSession.aggregate({
        where: { memberId },
        _count: { _all: true },
        _sum: { durationMinutes: true },
      }),
      this.prisma.workoutSession.groupBy({
        by: ['workoutType'],
        where: { memberId },
        _count: { workoutType: true },
        orderBy: { _count: { workoutType: 'desc' } },
        take: 1,
      }),
    ]);
    return {
      totalSessions: totals._count._all,
      totalMinutes: totals._sum.durationMinutes ?? 0,
      mostTrainedType: topType[0]?.workoutType ?? null,
    };
  }
}

/** A DATE column value from YYYY-MM-DD, and back. */
function asDate(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

function asIso(day: Date): string {
  return day.toISOString().slice(0, 10);
}
