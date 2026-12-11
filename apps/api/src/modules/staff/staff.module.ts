import { Module } from '@nestjs/common';
import { StaffController } from './presentation/controllers/staff.controller';
import { InviteStaffUseCase } from './application/use-cases/invite-staff.use-case';
import { DeactivateStaffUseCase } from './application/use-cases/deactivate-staff.use-case';
import { AssignRoleUseCase } from './application/use-cases/assign-role.use-case';
import { RemoveRoleUseCase } from './application/use-cases/remove-role.use-case';
import { ListStaffUseCase } from './application/use-cases/list-staff.use-case';
import { ResendStaffInviteUseCase } from './application/use-cases/resend-staff-invite.use-case';
import { StaffRepository } from './infrastructure/persistence/staff.repository';
import { RoleSettingsRepository } from './infrastructure/persistence/role-settings.repository';
import { RoleSettingsController } from './presentation/controllers/role-settings.controller';
import { ListRoleSettingsUseCase } from './application/use-cases/list-role-settings.use-case';
import { UpdateRoleSettingUseCase } from './application/use-cases/update-role-setting.use-case';
import { StaffInvitationsRepository } from './infrastructure/persistence/staff-invitations.repository';
import { StaffInvitationsController } from './presentation/controllers/staff-invitations.controller';
import { StaffInvitationAccessService } from './application/services/staff-invitation-access.service';
import { CancelStaffInvitationUseCase } from './application/use-cases/cancel-staff-invitation.use-case';
import { ResendStaffInvitationUseCase } from './application/use-cases/resend-staff-invitation.use-case';
import { PreviewStaffInvitationUseCase } from './application/use-cases/preview-staff-invitation.use-case';
import { AcceptStaffInvitationUseCase } from './application/use-cases/accept-staff-invitation.use-case';
import { OptionalJwtAuthGuard } from '../../common/guards/optional-jwt-auth.guard';

import { IdentityModule } from '../identity/identity.module';
@Module({
  imports: [IdentityModule],
  controllers: [StaffController, RoleSettingsController, StaffInvitationsController],
  providers: [
    StaffRepository,
    InviteStaffUseCase,
    DeactivateStaffUseCase,
    AssignRoleUseCase,
    RemoveRoleUseCase,
    ListStaffUseCase,
    ResendStaffInviteUseCase,
    RoleSettingsRepository,
    ListRoleSettingsUseCase,
    UpdateRoleSettingUseCase,
    StaffInvitationsRepository,
    StaffInvitationAccessService,
    CancelStaffInvitationUseCase,
    ResendStaffInvitationUseCase,
    PreviewStaffInvitationUseCase,
    AcceptStaffInvitationUseCase,
    OptionalJwtAuthGuard,
  ],
})
export class StaffModule {}
