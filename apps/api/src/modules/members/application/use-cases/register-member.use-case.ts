import { Injectable } from '@nestjs/common';
import { EmailService } from '../../../../common/email/email.service';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../../common/errors';
import { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission } from '../../../../common/auth/authorization';
import { Permission } from '../../../../common/enums';
import { MemberInviteLimits } from '../member-invite-limits';
import { hasMembershipExpired, planExpiryDate } from '../../domain/membership-expiry';
import { localDate } from '../../../../common/time/local-date';

export interface RegisterMemberInput {
  email: string;
  fullName: string;
  phone?: string;
  planId?: string;
  /** Required when planId is not provided. Format: YYYY-MM-DD */
  expiryDate?: string;
}

@Injectable()
export class RegisterMemberUseCase {
  constructor(
    private readonly repo: MembersRepository,
    private readonly email: EmailService,
    private readonly limits: MemberInviteLimits,
  ) {}

  async execute(gymId: string, input: RegisterMemberInput, caller: AuthenticatedUser) {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.MEMBERS_CREATE);
    // The answer says whether the email has an account, so it is rate limited per gym.
    await this.limits.assertCanRegister(gymId);

    const gym = await this.repo.findGymById(gymId);
    if (!gym) throw new NotFoundError('Gym not found', 'GYM_NOT_FOUND');

    let expiryDate: Date;
    if (input.planId) {
      const plan = await this.repo.findPlanById(input.planId, gymId);
      if (!plan) {
        throw new NotFoundError('Membership plan not found or inactive', 'PLAN_NOT_FOUND');
      }
      // From today in the gym's timezone, as a renewal of a lapsed membership does.
      expiryDate = planExpiryDate(localDate(new Date(), gym.timezone), plan.durationDays);
    } else if (input.expiryDate) {
      expiryDate = new Date(input.expiryDate);
      // A new member starts ACTIVE. With the expiry already passed they would show as active but be refused at
      // check-in (the same rule as reactivating), so the expiry must be today or later.
      if (hasMembershipExpired(expiryDate, gym.timezone)) {
        throw new ValidationError('Expiry date cannot be in the past', 'INVALID_EXPIRY_DATE');
      }
    } else {
      throw new ForbiddenError(
        'Either planId or expiryDate must be provided',
        'MISSING_EXPIRY',
      );
    }

    const existingUser = await this.repo.findUserByEmail(input.email);
    if (existingUser) {
      throw new ConflictError('Email is already in use', 'EMAIL_TAKEN');
    }

    const result = await this.repo.registerMember({
      gymId,
      email: input.email,
      fullName: input.fullName,
      phone: input.phone,
      planId: input.planId,
      expiryDate,
    });

    const emailSent = await this.email.sendMemberInvite({
      to: input.email,
      fullName: input.fullName,
      gymName: gym.name,
      gymCode: gym.code,
      gymLogoUrl: gym.profile?.logoUrl,
      gymAccent: gym.profile?.primaryColor,
      token: result.inviteToken,
    });

    // The token only travels by email.
    return {
      memberId: result.memberId,
      userId: result.userId,
      membershipNumber: result.membershipNumber,
      emailSent,
    };
  }
}
