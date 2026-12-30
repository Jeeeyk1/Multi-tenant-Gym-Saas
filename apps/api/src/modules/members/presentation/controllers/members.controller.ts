import { LimitQueryDto } from '../../../../common/dto/pagination-query.dto';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { MemberSelfGuard } from '../../../../common/guards/member-self.guard';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator';
import { RegisterMemberUseCase } from '../../application/use-cases/register-member.use-case';
import { ListMembersUseCase } from '../../application/use-cases/list-members.use-case';
import { GetMemberUseCase } from '../../application/use-cases/get-member.use-case';
import { GetMyMemberUseCase } from '../../application/use-cases/get-my-member.use-case';
import { GetMyProfileUseCase } from '../../application/use-cases/get-my-profile.use-case';
import { UpsertMyProfileUseCase } from '../../application/use-cases/upsert-my-profile.use-case';
import { LogWeightUseCase } from '../../application/use-cases/log-weight.use-case';
import { ListWeightLogsUseCase } from '../../application/use-cases/list-weight-logs.use-case';
import { SuspendMemberUseCase } from '../../application/use-cases/suspend-member.use-case';
import { ReactivateMemberUseCase } from '../../application/use-cases/reactivate-member.use-case';
import { RemoveMemberUseCase } from '../../application/use-cases/remove-member.use-case';
import { GetMemberQrUseCase } from '../../application/use-cases/get-member-qr.use-case';
import { RegisterDeviceTokenUseCase } from '../../application/use-cases/register-device-token.use-case';
import { UnregisterDeviceTokenUseCase } from '../../application/use-cases/unregister-device-token.use-case';
import { UnregisterDeviceTokenDto } from '../dto/unregister-device-token.dto';
import { UpdateMyPrivacyUseCase } from '../../application/use-cases/update-my-privacy.use-case';
import { ValidateBulkInviteUseCase } from '../../application/use-cases/validate-bulk-invite.use-case';
import { BulkInviteMembersUseCase } from '../../application/use-cases/bulk-invite-members.use-case';
import { DeleteMyAccountUseCase } from '../../application/use-cases/delete-my-account.use-case';
import { GetExpiringMembershipsUseCase } from '../../application/use-cases/get-expiring-memberships.use-case';
import { ListRenewalsDueUseCase } from '../../application/use-cases/list-renewals-due.use-case';
import { RegisterMemberDto } from '../dto/register-member.dto';
import { BulkInviteDto } from '../dto/bulk-invite.dto';
import { MAX_IMPORT_FILE_BYTES } from '../../application/bulk-invite/spreadsheet-parser';
import { ListMembersQueryDto } from '../dto/list-members-query.dto';
import { UpsertMyProfileDto } from '../dto/upsert-my-profile.dto';
import { LogWeightDto } from '../dto/log-weight.dto';
import { RegisterDeviceTokenDto } from '../dto/register-device-token.dto';
import { UpdateMyPrivacyDto } from '../dto/update-my-privacy.dto';
import { DeleteMyAccountDto } from '../dto/delete-my-account.dto';
import { ExpiringMembersQueryDto } from '../dto/expiring-members-query.dto';
import { RenewalsDueQueryDto } from '../dto/renewals-due-query.dto';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { UuidParamPipe } from '../../../../common/pipes/uuid-param.pipe';
import { singleFileLimits } from '../../../../common/uploads/upload-limits';
import { RequireActiveMembership } from '../../application/require-active-membership.decorator';

@Controller('gyms/:gymId/members')
@UseGuards(JwtAuthGuard)
export class MembersController {
  constructor(
    private readonly registerMemberUseCase: RegisterMemberUseCase,
    private readonly validateBulkInviteUseCase: ValidateBulkInviteUseCase,
    private readonly bulkInviteMembersUseCase: BulkInviteMembersUseCase,
    private readonly deleteMyAccountUseCase: DeleteMyAccountUseCase,
    private readonly getExpiringMembershipsUseCase: GetExpiringMembershipsUseCase,
    private readonly listRenewalsDueUseCase: ListRenewalsDueUseCase,
    private readonly listMembersUseCase: ListMembersUseCase,
    private readonly getMemberUseCase: GetMemberUseCase,
    private readonly getMyMemberUseCase: GetMyMemberUseCase,
    private readonly getMyProfileUseCase: GetMyProfileUseCase,
    private readonly upsertMyProfileUseCase: UpsertMyProfileUseCase,
    private readonly logWeightUseCase: LogWeightUseCase,
    private readonly listWeightLogsUseCase: ListWeightLogsUseCase,
    private readonly suspendMemberUseCase: SuspendMemberUseCase,
    private readonly reactivateMemberUseCase: ReactivateMemberUseCase,
    private readonly getMemberQrUseCase: GetMemberQrUseCase,
    private readonly registerDeviceTokenUseCase: RegisterDeviceTokenUseCase,
    private readonly unregisterDeviceTokenUseCase: UnregisterDeviceTokenUseCase,
    private readonly updateMyPrivacyUseCase: UpdateMyPrivacyUseCase,
    private readonly removeMemberUseCase: RemoveMemberUseCase,
  ) {}

  /**
   * POST /gyms/:gymId/members
   * Register a new member. Requires members.create permission.
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  register(
    @Param('gymId') gymId: string,
    @Body() dto: RegisterMemberDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.registerMemberUseCase.execute(
      gymId,
      {
        email: dto.email,
        fullName: dto.fullName,
        phone: dto.phone,
        planId: dto.planId,
        expiryDate: dto.expiryDate,
      },
      user,
    );
  }

  /**
   * POST /gyms/:gymId/members/bulk-invite/validate
   * Parse an uploaded .xlsx/.csv (at most 2,000 members, 50 columns) and return a preview
   * (ready/skip/invalid). No writes.
   * Requires members.create permission.
   */
  @Post('bulk-invite/validate')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: singleFileLimits(MAX_IMPORT_FILE_BYTES),
      fileFilter: (_req, file, cb) => {
        const ok = /\.(xlsx|csv)$/i.test(file.originalname);
        cb(ok ? null : new BadRequestException('Upload an .xlsx or .csv file'), ok);
      },
    }),
  )
  validateBulkInvite(
    @Param('gymId') gymId: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    if (!file) throw new BadRequestException('A spreadsheet file is required');
    return this.validateBulkInviteUseCase.execute(gymId, file.buffer, user);
  }

  /**
   * POST /gyms/:gymId/members/bulk-invite
   * Bulk-create the given members and queue their invite emails (sent asynchronously).
   * Requires members.create permission.
   */
  @Post('bulk-invite')
  @HttpCode(HttpStatus.OK)
  bulkInvite(
    @Param('gymId') gymId: string,
    @Body() dto: BulkInviteDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.bulkInviteMembersUseCase.execute(gymId, dto.members, user);
  }

  /**
   * GET /gyms/:gymId/members
   * List members (paginated). Requires members.view permission.
   */
  @Get()
  list(
    @Param('gymId') gymId: string,
    @Query() query: ListMembersQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.listMembersUseCase.execute(
      gymId,
      {
        page: query.page,
        limit: query.limit,
        search: query.search,
        status: query.status,
        expiringWithinDays: query.expiringWithinDays,
      },
      user,
    );
  }

  /**
   * GET /gyms/:gymId/members/expiring?days=7
   * Active memberships ending within `days` (gym's local dates) plus the expired count.
   * Requires members.renew. Declared before :memberId to avoid a route conflict.
   */
  @Get('expiring')
  expiring(
    @Param('gymId') gymId: string,
    @Query() query: ExpiringMembersQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.getExpiringMembershipsUseCase.execute(gymId, query.days, user);
  }

  /**
   * GET /gyms/:gymId/members/renewals-due?range=ALL&page=1&limit=25
   * Memberships expiring in the next 14 days or expired in the last 30 (gym's local dates), soonest expiry first,
   * with plan and last visit. Requires members.details. Declared before :memberId to avoid a route conflict.
   */
  @Get('renewals-due')
  renewalsDue(
    @Param('gymId') gymId: string,
    @Query() query: RenewalsDueQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.listRenewalsDueUseCase.execute(gymId, { range: query.range, page: query.page, limit: query.limit }, user);
  }

  /**
   * GET /gyms/:gymId/members/me
   * Get the authenticated member's own record. No members.view required.
   * Must be declared before :memberId to avoid route conflict.
   */
  @Get('me')
  getMe(
    @Param('gymId') gymId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.getMyMemberUseCase.execute(gymId, user);
  }

  /**
   * GET /gyms/:gymId/members/me/profile
   * Get authenticated member's fitness profile. No special permission required.
   * Must be declared before :memberId.
   */
  @Get('me/profile')
  getMyProfile(
    @Param('gymId') gymId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.getMyProfileUseCase.execute(gymId, user);
  }

  /**
   * PATCH /gyms/:gymId/members/me/profile
   * Upsert authenticated member's fitness profile.
   */
  @Patch('me/profile')
  @HttpCode(HttpStatus.OK)
  upsertMyProfile(
    @Param('gymId') gymId: string,
    @Body() dto: UpsertMyProfileDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.upsertMyProfileUseCase.execute(gymId, dto, user);
  }

  /**
   * POST /gyms/:gymId/members/me/device-token
   * Register or refresh the Expo push token for the authenticated user at this gym.
   */
  @Post('me/device-token')
  @HttpCode(HttpStatus.NO_CONTENT)
  registerDeviceToken(
    @Param('gymId') gymId: string,
    @Body() dto: RegisterDeviceTokenDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.registerDeviceTokenUseCase.execute(gymId, dto, user);
  }

  /**
   * DELETE /gyms/:gymId/members/me/device-token  { token }
   * Sign-out: removes the caller's push token (only if it is theirs). Always 204.
   */
  @Delete('me/device-token')
  @HttpCode(HttpStatus.NO_CONTENT)
  unregisterDeviceToken(
    @Param('gymId') gymId: string,
    @Body() dto: UnregisterDeviceTokenDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.unregisterDeviceTokenUseCase.execute(gymId, dto.token, user);
  }

  /**
   * PATCH /gyms/:gymId/members/me/privacy
   * Update the caller's privacy flags. Currently supports:
   *   - hideCheckinVisibility: hide identity in the public "who's checked in" view
   *   - hideFromMemberList:    hide from staff member search results
   * Returns the updated privacy row.
   */
  @Patch('me/privacy')
  @HttpCode(HttpStatus.OK)
  updateMyPrivacy(
    @Param('gymId') gymId: string,
    @Body() dto: UpdateMyPrivacyDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.updateMyPrivacyUseCase.execute(gymId, dto, user);
  }

  /**
   * POST /gyms/:gymId/members/me/delete-account
   * The caller deletes their own member account (needs their password). Personal, health and chat
   * data is deleted; renewals and check-ins stay without a name. A staff or owner login stays.
   */
  @Post('me/delete-account')
  @HttpCode(HttpStatus.OK)
  deleteMyAccount(
    @Param('gymId') gymId: string,
    @Body() dto: DeleteMyAccountDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.deleteMyAccountUseCase.execute(gymId, dto.password, user);
  }

  /**
   * GET /gyms/:gymId/members/:memberId
   * Get member detail. Requires members.view permission.
   */
  @Get(':memberId')
  getOne(
    @Param('gymId') gymId: string,
    @Param('memberId', UuidParamPipe) memberId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.getMemberUseCase.execute(gymId, memberId, user);
  }

  /**
   * GET /gyms/:gymId/members/:memberId/qr
   * Get member QR token. Staff: members.view. Member: own QR only.
   */
  @Get(':memberId/qr')
  getQr(
    @Param('gymId') gymId: string,
    @Param('memberId', UuidParamPipe) memberId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.getMemberQrUseCase.execute(gymId, memberId, user);
  }

  /**
   * PATCH /gyms/:gymId/members/:memberId/suspend
   * Suspend a member. Requires members.suspend permission.
   */
  @Patch(':memberId/suspend')
  @HttpCode(HttpStatus.OK)
  suspend(
    @Param('gymId') gymId: string,
    @Param('memberId', UuidParamPipe) memberId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.suspendMemberUseCase.execute(gymId, memberId, user);
  }

  /**
   * PATCH /gyms/:gymId/members/:memberId/reactivate
   * Reactivate a member. Requires members.edit permission.
   */
  @Patch(':memberId/reactivate')
  @HttpCode(HttpStatus.OK)
  reactivate(
    @Param('gymId') gymId: string,
    @Param('memberId', UuidParamPipe) memberId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reactivateMemberUseCase.execute(gymId, memberId, user);
  }

  /**
   * DELETE /gyms/:gymId/members/:memberId
   * Remove a member, the way a member deletes their own account: personal, health and chat data go, renewals and
   * check-ins stay without a name, and the login is anonymised when nothing else uses it (freeing the email).
   * Their sessions at this gym end. Requires members.delete permission.
   */
  @Delete(':memberId')
  @HttpCode(HttpStatus.OK)
  remove(
    @Param('gymId') gymId: string,
    @Param('memberId', UuidParamPipe) memberId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.removeMemberUseCase.execute(gymId, memberId, user);
  }

  /**
   * GET /gyms/:gymId/members/:memberId/profile
   * The member's own fitness profile. Member-only (MemberSelfGuard): staff get 403.
   */
  @Get(':memberId/profile')
  @UseGuards(MemberSelfGuard)
  getMemberProfile(
    @Param('gymId') gymId: string,
    @Param('memberId', UuidParamPipe) _memberId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    // MemberSelfGuard has checked that :memberId is the caller's membership here: the same as me/profile.
    return this.getMyProfileUseCase.execute(gymId, user);
  }

  /**
   * PATCH /gyms/:gymId/members/:memberId/profile
   * Update the member's own fitness profile. Member-only (MemberSelfGuard).
   */
  @Patch(':memberId/profile')
  @UseGuards(MemberSelfGuard)
  @HttpCode(HttpStatus.OK)
  upsertMemberProfile(
    @Param('gymId') gymId: string,
    @Param('memberId', UuidParamPipe) _memberId: string,
    @Body() dto: UpsertMyProfileDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    // MemberSelfGuard has checked that :memberId is the caller's membership here: the same as me/profile.
    return this.upsertMyProfileUseCase.execute(gymId, dto, user);
  }

  /**
   * POST /gyms/:gymId/members/:memberId/weight-logs
   * The member logs their own weight. Member-only (MemberSelfGuard).
   */
  @Post(':memberId/weight-logs')
  @UseGuards(MemberSelfGuard)
  @RequireActiveMembership()
  @HttpCode(HttpStatus.CREATED)
  logWeight(
    @Param('gymId') gymId: string,
    @Param('memberId', UuidParamPipe) memberId: string,
    @Body() dto: LogWeightDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.logWeightUseCase.execute(gymId, memberId, dto, user);
  }

  /**
   * GET /gyms/:gymId/members/:memberId/weight-logs
   * The member's own weight history. Member-only (MemberSelfGuard).
   */
  @Get(':memberId/weight-logs')
  @UseGuards(MemberSelfGuard)
  listWeightLogs(
    @Param('gymId') gymId: string,
    @Param('memberId', UuidParamPipe) memberId: string,
    @Query() query: LimitQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.listWeightLogsUseCase.execute(gymId, memberId, user, query.limit ?? 50);
  }
}
