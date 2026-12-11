import type { INestApplication } from '@nestjs/common';
import { RoleSettingKey } from '../../../src/common/auth/role-settings';
import { StaffRole } from '../../../src/common/enums';
import type { GymWorld, World } from './world';

export interface Route {
  method: string;
  /** Express path with the global prefix, e.g. /api/v1/gyms/:gymId/members/:memberId */
  path: string;
}

interface ExpressLayer {
  route?: { path: string; methods: Record<string, boolean> };
}

/** Every HTTP route the running app serves, read from the Express router (so new routes are included). */
export function listRoutes(app: INestApplication): Route[] {
  const router = app.getHttpAdapter().getInstance()._router as { stack: ExpressLayer[] };
  return router.stack.flatMap((layer) => {
    const route = layer.route;
    if (!route) return [];
    return Object.keys(route.methods)
      .filter((m) => route.methods[m])
      .map((m) => ({ method: m.toUpperCase(), path: route.path }));
  });
}

export function gymRoutes(app: INestApplication): Route[] {
  return listRoutes(app).filter((r) => r.path.includes('/gyms/:gymId'));
}

export const routeKey = (r: Route) => `${r.method} ${r.path}`;

export function paramNames(path: string): string[] {
  return [...path.matchAll(/:(\w+)/g)].map((m) => m[1]);
}

/**
 * Route parameters that are not a record of the gym in the URL: a person-to-person block (blocks are
 * FitOps-wide), a role setting name, a calendar week. Any other parameter names something the gym owns.
 */
const NOT_GYM_RECORDS = new Set(['userId', 'key', 'weekStart']);

export function gymOwnedParams(path: string): string[] {
  return paramNames(path).filter((p) => p !== 'gymId' && !NOT_GYM_RECORDS.has(p));
}

/** The id `gym` holds for a route parameter. */
export function paramValue(name: string, path: string, gym: GymWorld, world: World): string {
  switch (name) {
    case 'gymId': return gym.gymId;
    case 'memberId': return gym.member1.memberId;
    case 'conversationId': return gym.generalConversationId;
    case 'channelId': return gym.channelId;
    case 'msgId':
    case 'messageId': return gym.messageId;
    case 'planId': return gym.planId;
    case 'checkinId': return gym.checkinId;
    case 'staffId': return gym.staff.staffId;
    case 'roleId': return world.roleIds[StaffRole.TRAINER];
    case 'requestId': return gym.joinRequestId;
    case 'submissionId': return gym.submissionId;
    case 'id': return path.includes('/announcements/') ? gym.announcementId : gym.submissionId;
    case 'exerciseId': return gym.leaderboardExerciseId;
    case 'badgeId': return gym.memberBadgeId;
    case 'invoiceId': return gym.invoiceId;
    case 'logId': return gym.foodLogId;
    case 'routineId': return gym.routineId;
    case 'sessionId': return gym.sessionId;
    case 'userId': return gym.member1.userId;
    case 'key': return RoleSettingKey.STAFF_MANAGES_LEADERBOARD;
    case 'weekStart': return '2026-11-30';
    case 'actionId': return gym.pendingActionId;
    case 'invitationId': return gym.staffInvitationId;
    default:
      throw new Error(`No fixture id for route parameter :${name} — add one in support/routes.ts`);
  }
}

/** The concrete URL: `:gymId` from `urlGym`, every other parameter from `idsGym`. */
export function fillPath(path: string, urlGym: GymWorld, idsGym: GymWorld, world: World): string {
  return path.replace(/:(\w+)/g, (_, name: string) =>
    paramValue(name, path, name === 'gymId' ? urlGym : idsGym, world),
  );
}
