import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { OptionalJwtAuthGuard } from '../../../../common/guards/optional-jwt-auth.guard';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { AuthThrottle } from '../../../identity/presentation/guards/auth-throttle.guard';
import { PreviewStaffInvitationUseCase } from '../../application/use-cases/preview-staff-invitation.use-case';
import { AcceptStaffInvitationUseCase } from '../../application/use-cases/accept-staff-invitation.use-case';
import { AcceptStaffInvitationDto, StaffInvitationTokenDto } from '../dto/staff-invitation-token.dto';

/**
 * Public routes behind the emailed staff invitation link. The token is sent in the body, never the URL, so it
 * stays out of access logs. A signed-in caller must be the invited account (OptionalJwtAuthGuard).
 */
@Controller('auth/staff-invite')
@UseGuards(OptionalJwtAuthGuard)
export class StaffInvitationsController {
  constructor(
    private readonly previewInvitation: PreviewStaffInvitationUseCase,
    private readonly acceptInvitation: AcceptStaffInvitationUseCase,
  ) {}

  /**
   * POST /auth/staff-invite/preview
   * The gym, invited email and role, and whether accepting needs a password.
   */
  @Post('preview')
  @AuthThrottle()
  @HttpCode(HttpStatus.OK)
  preview(@Body() dto: StaffInvitationTokenDto, @CurrentUser() session: AuthenticatedUser | undefined) {
    return this.previewInvitation.execute(dto.token, session);
  }

  /**
   * POST /auth/staff-invite/accept
   * Accepts the invitation: the invited account becomes staff at the gym with the invited role.
   */
  @Post('accept')
  @AuthThrottle()
  @HttpCode(HttpStatus.OK)
  accept(@Body() dto: AcceptStaffInvitationDto, @CurrentUser() session: AuthenticatedUser | undefined) {
    return this.acceptInvitation.execute(dto.token, dto.password, session);
  }
}
