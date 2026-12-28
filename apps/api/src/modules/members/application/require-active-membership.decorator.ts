import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { ActiveMembershipGuard, REQUIRE_ACTIVE_MEMBERSHIP, type RequireActiveMembershipOptions } from './active-membership.guard';

/**
 * Marks a member write (logging a workout or a meal, posting or reacting in chat, joining a channel...) that an
 * expired membership may not do: core-flows §13, an expired membership is read-only. ActiveMembershipGuard answers
 * 403 MEMBERSHIP_NOT_ACTIVE unless the caller's membership here is ACTIVE (`effectiveMemberStatus`, so an ACTIVE row
 * past its expiry date counts as expired). Staff and org tokens without a membership here are not affected.
 *
 * Put it on the handler (HTTP route or chat socket event), so it runs after the controller's JwtAuthGuard and
 * MemberAccessGuard. The integration route sweep (expired-membership.int-spec.ts) fails for a new member write route
 * that has neither this decorator nor a place on its allowed list.
 */
export const RequireActiveMembership = (options: RequireActiveMembershipOptions = {}) =>
  applyDecorators(SetMetadata(REQUIRE_ACTIVE_MEMBERSHIP, options), UseGuards(ActiveMembershipGuard));
