import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { StaffInvitationAccessService } from '../services/staff-invitation-access.service';

export interface StaffInvitationPreview {
  gymName: string;
  email: string;
  /** As the inviter typed it. */
  fullName: string;
  role: string | null;
  expiresAt: Date;
  /** True when accepting must set a password (no account yet, or one that never set a password). */
  passwordRequired: boolean;
}

/** What the accept page shows before the person accepts. Only for the holder of the emailed token. */
@Injectable()
export class PreviewStaffInvitationUseCase {
  constructor(private readonly access: StaffInvitationAccessService) {}

  async execute(token: string, session: AuthenticatedUser | undefined): Promise<StaffInvitationPreview> {
    const { invitation, account } = await this.access.load(token, session);
    return {
      gymName: invitation.gym.name,
      email: invitation.email,
      fullName: invitation.fullName,
      role: invitation.role,
      expiresAt: invitation.expiresAt,
      passwordRequired: !account?.hasPassword,
    };
  }
}
