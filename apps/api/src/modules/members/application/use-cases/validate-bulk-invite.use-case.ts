import { Injectable } from '@nestjs/common';
import { MembersRepository } from '../../infrastructure/persistence/members.repository';
import { parseMemberSpreadsheet } from '../bulk-invite/spreadsheet-parser';
import { BulkInvitePreview, BulkInviteRowResult } from '../bulk-invite/bulk-invite.types';
import { isAcceptableEmail } from '../../../../common/dto/email-shape';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertPermission } from '../../../../common/auth/authorization';
import { Permission } from '../../../../common/enums';
import { MemberInviteLimits } from '../member-invite-limits';

/**
 * Parses an uploaded member spreadsheet and returns a preview classifying each row
 * as ready / skipped / invalid. Writes nothing — this is the "review before send" step.
 */
@Injectable()
export class ValidateBulkInviteUseCase {
  constructor(
    private readonly repo: MembersRepository,
    private readonly limits: MemberInviteLimits,
  ) {}

  async execute(gymId: string, buffer: Buffer, caller: AuthenticatedUser): Promise<BulkInvitePreview> {
    assertPermission(caller, Permission.MEMBERS_CREATE);
    await this.limits.assertCanValidateBulk(gymId);

    const parsed = await parseMemberSpreadsheet(buffer);

    const candidateEmails = [...new Set(parsed.filter((r) => isAcceptableEmail(r.email)).map((r) => r.email))];
    // Only people already in this gym are flagged: whether an email has an account elsewhere is not
    // this gym's business (those rows show as ready, and the import skips them if they exist).
    const existing = candidateEmails.length ? await this.repo.findEmailsOfGymMembers(gymId, candidateEmails) : new Set<string>();

    const seenInFile = new Set<string>();
    const rows: BulkInviteRowResult[] = parsed.map((row) => {
      if (!row.email || !isAcceptableEmail(row.email)) {
        return { ...row, status: 'invalid', reason: 'Missing or invalid email' };
      }
      if (!row.fullName) {
        return { ...row, status: 'invalid', reason: 'Missing name' };
      }
      if (!row.expiryDate) {
        return { ...row, status: 'invalid', reason: 'Missing or unrecognized expiry date' };
      }
      if (seenInFile.has(row.email)) {
        return { ...row, status: 'duplicate_in_file', reason: 'Email appears more than once in the file' };
      }
      seenInFile.add(row.email);
      if (existing.has(row.email)) {
        return { ...row, status: 'already_registered', reason: 'Already a member of this gym' };
      }
      return { ...row, status: 'ready' };
    });

    return {
      rows,
      summary: {
        total: rows.length,
        ready: rows.filter((r) => r.status === 'ready').length,
        skipped: rows.filter((r) => r.status === 'duplicate_in_file' || r.status === 'already_registered').length,
        invalid: rows.filter((r) => r.status === 'invalid').length,
      },
    };
  }
}
