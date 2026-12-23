import { Injectable, Logger } from '@nestjs/common';
import { NotFoundError } from '../../../../common/errors';
import { MembersRepository } from '../../infrastructure/persistence/members.repository';
import { isAcceptableEmail } from '../../../../common/dto/email-shape';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertPermission } from '../../../../common/auth/authorization';
import { Permission } from '../../../../common/enums';
import { maskEmail } from '../../../../common/logger/mask-email';
import { MemberInviteLimits } from '../member-invite-limits';

export interface BulkInviteMemberInput {
  email: string;
  fullName: string;
  /** YYYY-MM-DD */
  expiryDate: string;
}

export interface BulkInviteResult {
  created: number;
  skipped: { email: string; reason: string }[];
}

/**
 * Creates the given members synchronously (no email sent here) and enqueues each
 * invite for the async sender cron. Re-validates every row server-side and skips
 * bad/duplicate rows rather than failing the whole batch, so one bad row can't block
 * the rest. Emails go out in the background.
 */
@Injectable()
export class BulkInviteMembersUseCase {
  private readonly logger = new Logger(BulkInviteMembersUseCase.name);

  constructor(
    private readonly repo: MembersRepository,
    private readonly limits: MemberInviteLimits,
  ) {}

  async execute(
    gymId: string,
    members: BulkInviteMemberInput[],
    caller: AuthenticatedUser,
  ): Promise<BulkInviteResult> {
    assertPermission(caller, Permission.MEMBERS_CREATE);
    await this.limits.assertCanImportBulk(gymId);

    const gym = await this.repo.findGymById(gymId);
    if (!gym) throw new NotFoundError('Gym not found', 'GYM_NOT_FOUND');

    // People already in this gym are named as such; for anyone else a failed row gets the same generic
    // reason, so the import doesn't say whether an email has an account at another gym.
    const candidates = members.map((m) => m.email?.trim().toLowerCase() ?? '').filter(isAcceptableEmail);
    const alreadyHere = candidates.length ? await this.repo.findEmailsOfGymMembers(gymId, candidates) : new Set<string>();

    const skipped: BulkInviteResult['skipped'] = [];
    let created = 0;
    const seen = new Set<string>();

    for (const raw of members) {
      const email = raw.email?.trim().toLowerCase() ?? '';
      const fullName = raw.fullName?.trim() ?? '';
      const expiry = new Date(raw.expiryDate);

      // Server-side re-validation — never trust the client's classification.
      if (!isAcceptableEmail(email)) { skipped.push({ email, reason: 'Invalid email' }); continue; }
      if (!fullName) { skipped.push({ email, reason: 'Missing name' }); continue; }
      if (Number.isNaN(expiry.getTime())) { skipped.push({ email, reason: 'Invalid expiry date' }); continue; }
      if (seen.has(email)) { skipped.push({ email, reason: 'Duplicate in request' }); continue; }
      seen.add(email);
      if (alreadyHere.has(email)) { skipped.push({ email, reason: 'Already a member of this gym' }); continue; }

      try {
        await this.repo.bulkCreateMemberWithOutbox({ gymId, email, fullName, expiryDate: expiry });
        created++;
      } catch (err) {
        // Most likely the email has an account (unique constraint). Not said, see above.
        this.logger.warn(`bulk invite skipped ${maskEmail(email)} gym=${gymId}: ${err instanceof Error ? err.message : String(err)}`);
        skipped.push({ email, reason: 'Could not be invited' });
      }
    }

    return { created, skipped };
  }
}
