import { PREFIX } from './http';
import type { Route } from './routes';
import { uniqueEmail, type GymWorld, type World } from './world';

type BodyFor = (gym: GymWorld, world: World) => object;

const G = `${PREFIX}/gyms/:gymId`;

/**
 * Valid request bodies for the cross-tenant sweep, keyed by "METHOD path". `gym` is the gym whose record ids
 * the request carries, so in the reverse sweep the body names gym B's records. A route that validates its
 * body needs an entry here, or the sweep only reaches the validation pipe (it reports a 400).
 * Routes whose path has only `:gymId` are swept when they have an entry, because the body carries ids.
 */
const BODIES: Record<string, BodyFor> = {
  // Path carries the other gym's ids.
  [`POST ${G}/conversations/:conversationId/messages`]: (g) => ({ content: 'Hi', replyToId: g.messageId }),
  [`POST ${G}/conversations/:conversationId/messages/:msgId/react`]: () => ({ emoji: '👍' }),
  [`POST ${G}/chat/messages/:messageId/report`]: () => ({ reason: 'SPAM' }),
  [`POST ${G}/staff/:staffId/roles`]: (_g, w) => ({ roleId: w.roleIds.TRAINER }),
  [`POST ${G}/members/:memberId/weight-logs`]: () => ({ weightKg: 81 }),
  [`PUT ${G}/badges/ladders/:exerciseId`]: () => ({ enabled: true, bronzeKg: 60, silverKg: 80, goldKg: 100 }),
  [`PATCH ${G}/badges/my/:badgeId`]: () => ({ equipped: true }),
  [`POST ${G}/members/:memberId/renew`]: (g) => ({ amountPaid: 1500, planId: g.planId }),
  [`POST ${G}/subscription/invoices/:invoiceId/pay`]: () => ({ reference: 'REF-123' }),
  [`PATCH ${G}/leaderboard/submissions/:submissionId/reject`]: () => ({ reason: 'Blurry photo' }),
  [`PUT ${G}/workout-routines/:routineId`]: (g) => ({
    name: 'Renamed',
    exercises: [{ exerciseId: g.libraryExerciseId }],
  }),

  // Only the body carries the other gym's ids.
  [`POST ${G}/checkins`]: (g) => ({ method: 'MANUAL_STAFF', memberId: g.member2.memberId }),
  [`POST ${G}/members`]: (g) => ({ email: uniqueEmail('swept'), fullName: 'Swept Person', planId: g.planId }),
  [`POST ${G}/leaderboard/submissions`]: (g) => ({
    exerciseId: g.leaderboardExerciseId,
    weightKg: 90,
    reps: 3,
    photoUrl: 'https://res.cloudinary.com/integration-tests/image/upload/leaderboard/x.jpg',
    memberId: g.member2.memberId,
  }),
  [`PUT ${G}/leaderboard/config`]: (g) => ({
    exercises: [{ exerciseId: g.leaderboardExerciseId, isActive: true, displayOrder: 0 }],
  }),
  [`POST ${G}/badges/award`]: (g) => ({ memberId: g.member2.memberId, customBadgeId: g.customBadgeId }),
  [`POST ${G}/badges/milestone`]: (g) => ({
    exerciseId: g.leaderboardExerciseId,
    badgeName: 'Big press',
    weightKg: 100,
    icon: 'barbell',
    color: '#F59E0B',
  }),
  [`POST ${G}/badges/my/seen`]: (g) => ({ badgeIds: [g.memberBadgeId] }),
  [`POST ${G}/workout-sessions`]: (g) => ({
    workoutType: 'strength',
    startedAt: new Date(Date.now() - 3_600_000).toISOString(),
    endedAt: new Date().toISOString(),
    durationMinutes: 60,
    routineId: g.routineId,
  }),
};

export function sampleBody(route: Route, gym: GymWorld, world: World): object | undefined {
  return BODIES[`${route.method} ${route.path}`]?.(gym, world);
}
