import { Module } from '@nestjs/common';
import { AdminController } from './presentation/controllers/admin.controller';
import { AdminRepository } from './infrastructure/persistence/admin.repository';
import { SystemAdminGuard } from './presentation/guards/system-admin.guard';
import { GetPlatformStatsUseCase } from './application/use-cases/get-platform-stats.use-case';
import { ListGymsUseCase } from './application/use-cases/list-gyms.use-case';
import { GetGymDetailUseCase } from './application/use-cases/get-gym-detail.use-case';
import { CreateGymClientUseCase } from './application/use-cases/create-gym-client.use-case';
import { UpdateGymStatusUseCase } from './application/use-cases/update-gym-status.use-case';
import { ListUsersUseCase } from './application/use-cases/list-users.use-case';
import { ListPlansUseCase } from './application/use-cases/list-plans.use-case';
import { ListBillingPlansUseCase } from './application/use-cases/list-billing-plans.use-case';
import { UpdateBillingPlanAiCapsUseCase } from './application/use-cases/update-billing-plan-ai-caps.use-case';
import { CreatePlanUseCase } from './application/use-cases/create-plan.use-case';
import { UpdatePlanUseCase } from './application/use-cases/update-plan.use-case';
import { DeletePlanUseCase } from './application/use-cases/delete-plan.use-case';
import { ResendInviteUseCase } from './application/use-cases/resend-invite.use-case';
import { BillingModule } from '../billing/billing.module';
import { LeadsModule } from '../leads/leads.module';
import { IdentityModule } from '../identity/identity.module';
import { AdminAuditModule } from '../admin-audit/admin-audit.module';

@Module({
  imports: [BillingModule, LeadsModule, IdentityModule, AdminAuditModule],
  controllers: [AdminController],
  providers: [
    AdminRepository,
    SystemAdminGuard,
    GetPlatformStatsUseCase,
    ListGymsUseCase,
    GetGymDetailUseCase,
    CreateGymClientUseCase,
    UpdateGymStatusUseCase,
    ListUsersUseCase,
    ListPlansUseCase,
    ListBillingPlansUseCase,
    UpdateBillingPlanAiCapsUseCase,
    CreatePlanUseCase,
    UpdatePlanUseCase,
    DeletePlanUseCase,
    ResendInviteUseCase,
  ],
})
export class AdminModule {}
