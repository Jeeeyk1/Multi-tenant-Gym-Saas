import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator';
import { InviteStaffUseCase } from '../../application/use-cases/invite-staff.use-case';
import { DeactivateStaffUseCase } from '../../application/use-cases/deactivate-staff.use-case';
import { AssignRoleUseCase } from '../../application/use-cases/assign-role.use-case';
import { RemoveRoleUseCase } from '../../application/use-cases/remove-role.use-case';
import { ListStaffUseCase } from '../../application/use-cases/list-staff.use-case';
import { ResendStaffInviteUseCase } from '../../application/use-cases/resend-staff-invite.use-case';
import { CancelStaffInvitationUseCase } from '../../application/use-cases/cancel-staff-invitation.use-case';
import { ResendStaffInvitationUseCase } from '../../application/use-cases/resend-staff-invitation.use-case';
import { InviteStaffDto } from '../dto/invite-staff.dto';
import { AssignRoleDto } from '../dto/assign-role.dto';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { UuidParamPipe } from '../../../../common/pipes/uuid-param.pipe';

@Controller('gyms/:gymId/staff')
@UseGuards(JwtAuthGuard)
export class StaffController {
  constructor(
    private readonly inviteStaffUseCase: InviteStaffUseCase,
    private readonly deactivateStaffUseCase: DeactivateStaffUseCase,
    private readonly assignRoleUseCase: AssignRoleUseCase,
    private readonly removeRoleUseCase: RemoveRoleUseCase,
    private readonly listStaffUseCase: ListStaffUseCase,
    private readonly resendStaffInviteUseCase: ResendStaffInviteUseCase,
    private readonly cancelInvitationUseCase: CancelStaffInvitationUseCase,
    private readonly resendInvitationUseCase: ResendStaffInvitationUseCase,
  ) {}

  /**
   * POST /gyms/:gymId/staff
   * Invite someone to the team. Creates a pending invitation and emails the link; they become staff when
   * they accept. Same response whether or not the email has an account. Requires staff.manage.
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  invite(
    @Param('gymId') gymId: string,
    @Body() dto: InviteStaffDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.inviteStaffUseCase.execute(
      gymId,
      { email: dto.email!, fullName: dto.fullName!, phone: dto.phone, role: dto.role },
      user,
    );
  }

  /**
   * POST /gyms/:gymId/staff/invitations/:invitationId/resend
   * Email an open invitation again with a new link and expiry. Requires staff.manage.
   */
  @Post('invitations/:invitationId/resend')
  @HttpCode(HttpStatus.OK)
  resendInvitation(
    @Param('gymId') gymId: string,
    @Param('invitationId', UuidParamPipe) invitationId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.resendInvitationUseCase.execute(gymId, invitationId, user);
  }

  /**
   * DELETE /gyms/:gymId/staff/invitations/:invitationId
   * Cancel an open invitation; its link stops working. Requires staff.manage.
   */
  @Delete('invitations/:invitationId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async cancelInvitation(
    @Param('gymId') gymId: string,
    @Param('invitationId', UuidParamPipe) invitationId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    await this.cancelInvitationUseCase.execute(gymId, invitationId, user);
  }

  /**
   * POST /gyms/:gymId/staff/:staffId/resend-invite
   * Email a fresh activation link to a staff record created before invitations needed accepting
   * (migration 0075) whose person hasn't activated yet. Requires staff.manage.
   */
  @Post(':staffId/resend-invite')
  @HttpCode(HttpStatus.OK)
  resendInvite(
    @Param('gymId') gymId: string,
    @Param('staffId') staffId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.resendStaffInviteUseCase.execute(gymId, staffId, user);
  }

  /**
   * DELETE /gyms/:gymId/staff/:staffId
   * Deactivate a staff member. Requires staff.manage permission.
   */
  @Delete(':staffId')
  @HttpCode(HttpStatus.NO_CONTENT)
  deactivate(
    @Param('gymId') gymId: string,
    @Param('staffId') staffId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.deactivateStaffUseCase.execute(gymId, staffId, user);
  }

  /**
   * POST /gyms/:gymId/staff/:staffId/roles
   * Assign a role to a staff member. Requires staff.manage permission.
   */
  @Post(':staffId/roles')
  @HttpCode(HttpStatus.CREATED)
  assignRole(
    @Param('gymId') gymId: string,
    @Param('staffId') staffId: string,
    @Body() dto: AssignRoleDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.assignRoleUseCase.execute(gymId, staffId, { roleId: dto.roleId! }, user);
  }

  /**
   * DELETE /gyms/:gymId/staff/:staffId/roles/:roleId
   * Remove a role from a staff member. Requires staff.manage permission.
   */
  @Delete(':staffId/roles/:roleId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeRole(
    @Param('gymId') gymId: string,
    @Param('staffId') staffId: string,
    @Param('roleId') roleId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.removeRoleUseCase.execute(gymId, staffId, roleId, user);
  }

  /**
   * GET /gyms/:gymId/staff
   * Staff records (`kind: STAFF`), then open invitations (`kind: INVITATION`, only what the inviter typed).
   * Requires staff.view or staff.manage permission.
   */
  @Get()
  list(@Param('gymId') gymId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.listStaffUseCase.execute(gymId, user);
  }

  /**
   * GET /gyms/:gymId/staff/roles
   * List available system roles for role assignment UI.
   * Must be declared before :staffId to avoid route conflict.
   */
  @Get('roles')
  listRoles() {
    return this.listStaffUseCase.listRoles();
  }
}
