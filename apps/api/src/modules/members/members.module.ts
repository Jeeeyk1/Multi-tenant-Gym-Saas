import { MemberInviteLimits } from './application/member-invite-limits';
import { Module } from '@nestjs/common';
import { MembersRepository } from './infrastructure/persistence/members.repository';
import { RegisterMemberUseCase } from './application/use-cases/register-member.use-case';
import { ValidateBulkInviteUseCase } from './application/use-cases/validate-bulk-invite.use-case';
import { BulkInviteMembersUseCase } from './application/use-cases/bulk-invite-members.use-case';
import { ListMembersUseCase } from './application/use-cases/list-members.use-case';
import { GetMemberUseCase } from './application/use-cases/get-member.use-case';
import { GetMyMemberUseCase } from './application/use-cases/get-my-member.use-case';
import { GetMyProfileUseCase } from './application/use-cases/get-my-profile.use-case';
import { UpsertMyProfileUseCase } from './application/use-cases/upsert-my-profile.use-case';
import { GetMemberProfileUseCase } from './application/use-cases/get-member-profile.use-case';
import { UpsertMemberProfileUseCase } from './application/use-cases/upsert-member-profile.use-case';
import { LogWeightUseCase } from './application/use-cases/log-weight.use-case';
import { ListWeightLogsUseCase } from './application/use-cases/list-weight-logs.use-case';
import { SuspendMemberUseCase } from './application/use-cases/suspend-member.use-case';
import { ReactivateMemberUseCase } from './application/use-cases/reactivate-member.use-case';
import { RemoveMemberUseCase } from './application/use-cases/remove-member.use-case';
import { GetMemberQrUseCase } from './application/use-cases/get-member-qr.use-case';
import { UnregisterDeviceTokenUseCase } from './application/use-cases/unregister-device-token.use-case';
import { RegisterDeviceTokenUseCase } from './application/use-cases/register-device-token.use-case';
import { UpdateMyPrivacyUseCase } from './application/use-cases/update-my-privacy.use-case';
import { GetExpiringMembershipsUseCase } from './application/use-cases/get-expiring-memberships.use-case';
import { ListRenewalsDueUseCase } from './application/use-cases/list-renewals-due.use-case';
import { DeleteMyAccountUseCase } from './application/use-cases/delete-my-account.use-case';
import { MembersController } from './presentation/controllers/members.controller';
import { StorageModule } from '../../common/adapters/storage/storage.module';
import { RateLimiterService } from '../../common/rate-limiter/rate-limiter.service';

import { IdentityModule } from '../identity/identity.module';
@Module({
  imports: [StorageModule, IdentityModule],
  controllers: [MembersController],
  providers: [
    MembersRepository,
    RegisterMemberUseCase,
    ValidateBulkInviteUseCase,
    BulkInviteMembersUseCase,
    ListMembersUseCase,
    GetMemberUseCase,
    GetMyMemberUseCase,
    GetMyProfileUseCase,
    UpsertMyProfileUseCase,
    GetMemberProfileUseCase,
    UpsertMemberProfileUseCase,
    LogWeightUseCase,
    ListWeightLogsUseCase,
    SuspendMemberUseCase,
    ReactivateMemberUseCase,
    GetMemberQrUseCase,
    RegisterDeviceTokenUseCase,
    UnregisterDeviceTokenUseCase,
    UpdateMyPrivacyUseCase,
    RemoveMemberUseCase,
    DeleteMyAccountUseCase,
    GetExpiringMembershipsUseCase,
    ListRenewalsDueUseCase,
    RateLimiterService,
    MemberInviteLimits,
  ],
  exports: [MembersRepository, RegisterMemberUseCase, SuspendMemberUseCase, ReactivateMemberUseCase],
})
export class MembersModule {}
