import { PageQueryDto } from '../../../../common/dto/pagination-query.dto';
import {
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
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { UuidParamPipe } from '../../../../common/pipes/uuid-param.pipe';
import { SystemAdminGuard } from '../guards/system-admin.guard';
import { GetPlatformStatsUseCase } from '../../application/use-cases/get-platform-stats.use-case';
import { ListGymsUseCase } from '../../application/use-cases/list-gyms.use-case';
import { GetGymDetailUseCase } from '../../application/use-cases/get-gym-detail.use-case';
import { CreateGymClientUseCase } from '../../application/use-cases/create-gym-client.use-case';
import { UpdateGymStatusUseCase } from '../../application/use-cases/update-gym-status.use-case';
import { ListUsersUseCase } from '../../application/use-cases/list-users.use-case';
import { ListPlansUseCase } from '../../application/use-cases/list-plans.use-case';
import { ListBillingPlansUseCase } from '../../application/use-cases/list-billing-plans.use-case';
import { UpdateBillingPlanAiCapsUseCase } from '../../application/use-cases/update-billing-plan-ai-caps.use-case';
import { CreatePlanUseCase } from '../../application/use-cases/create-plan.use-case';
import { UpdatePlanUseCase } from '../../application/use-cases/update-plan.use-case';
import { DeletePlanUseCase } from '../../application/use-cases/delete-plan.use-case';
import { ResendInviteUseCase } from '../../application/use-cases/resend-invite.use-case';
import { MarkInvoicePaidUseCase } from '../../../billing/application/use-cases/mark-invoice-paid.use-case';
import { RejectPaymentUseCase } from '../../../billing/application/use-cases/reject-payment.use-case';
import { ExtendTrialUseCase } from '../../../billing/application/use-cases/extend-trial.use-case';
import { BillingRepository } from '../../../billing/infrastructure/persistence/billing.repository';
import { ListSignupRequestsUseCase } from '../../../leads/application/use-cases/list-signup-requests.use-case';
import { GetSignupRequestUseCase } from '../../../leads/application/use-cases/get-signup-request.use-case';
import { UpdateSignupRequestStatusUseCase } from '../../../leads/application/use-cases/update-signup-request-status.use-case';
import { ConvertSignupRequestUseCase } from '../../../leads/application/use-cases/convert-signup-request.use-case';
import { UpdateSignupRequestStatusDto } from '../../../leads/presentation/dto/update-signup-request-status.dto';
import { ConvertSignupRequestDto } from '../../../leads/presentation/dto/convert-signup-request.dto';
import { CreateGymClientDto } from '../dto/create-gym-client.dto';
import { UpdateGymStatusDto } from '../dto/update-gym-status.dto';
import { CreatePlanDto } from '../dto/create-plan.dto';
import { UpdatePlanDto } from '../dto/update-plan.dto';
import { ListGymsQueryDto, ListUsersQueryDto } from '../dto/list-admin-query.dto';
import { RejectPaymentDto } from '../dto/reject-payment.dto';
import { ExtendTrialDto } from '../dto/extend-trial.dto';
import { UpdateBillingPlanAiCapsDto } from '../dto/update-billing-plan-ai-caps.dto';
import type { SystemAdminAuthUser } from '../../../../common/types/auth.types';
import { ClientIpService } from '../../../../common/rate-limiter/client-ip.service';
import { adminActorFrom } from '../../../admin-audit/application/admin-actor';

/** A request that passed SystemAdminGuard. */
type AdminRequest = Request & { admin: SystemAdminAuthUser };

@Controller('admin')
@UseGuards(SystemAdminGuard)
export class AdminController {
  constructor(
    private readonly getStats: GetPlatformStatsUseCase,
    private readonly listGyms: ListGymsUseCase,
    private readonly getGymDetail: GetGymDetailUseCase,
    private readonly createGymClient: CreateGymClientUseCase,
    private readonly updateGymStatus: UpdateGymStatusUseCase,
    private readonly listUsers: ListUsersUseCase,
    private readonly listPlans: ListPlansUseCase,
    private readonly listBillingPlans: ListBillingPlansUseCase,
    private readonly updateBillingPlanAiCaps: UpdateBillingPlanAiCapsUseCase,
    private readonly createPlan: CreatePlanUseCase,
    private readonly updatePlan: UpdatePlanUseCase,
    private readonly deletePlan: DeletePlanUseCase,
    private readonly resendInvite: ResendInviteUseCase,
    private readonly markInvoicePaid: MarkInvoicePaidUseCase,
    private readonly rejectPayment: RejectPaymentUseCase,
    private readonly extendTrial: ExtendTrialUseCase,
    private readonly billing: BillingRepository,
    private readonly listSignupRequests: ListSignupRequestsUseCase,
    private readonly getSignupRequest: GetSignupRequestUseCase,
    private readonly updateSignupRequestStatus: UpdateSignupRequestStatusUseCase,
    private readonly convertSignupRequest: ConvertSignupRequestUseCase,
    private readonly clientIp: ClientIpService,
  ) {}

  // ── Lead capture (signup requests) ────────────────────────────────────────

  /** GET /admin/signup-requests — the lead queue, newest first. */
  @Get('signup-requests')
  signupRequests() {
    return this.listSignupRequests.execute();
  }

  /** GET /admin/signup-requests/:id — prefill data for the "Convert" flow. */
  @Get('signup-requests/:id')
  signupRequest(@Param('id', UuidParamPipe) id: string) {
    return this.getSignupRequest.execute(id);
  }

  /** PATCH /admin/signup-requests/:id/status — mark CONTACTED or REJECTED. */
  @Patch('signup-requests/:id/status')
  @HttpCode(HttpStatus.OK)
  updateSignupRequestStatusAction(
    @Param('id', UuidParamPipe) id: string,
    @Body() dto: UpdateSignupRequestStatusDto,
    @Req() req: AdminRequest,
  ) {
    return this.updateSignupRequestStatus.execute(id, dto.status, dto.notes, adminActorFrom(req, this.clientIp));
  }

  /** POST /admin/signup-requests/:id/convert — link the gym created for this lead. */
  @Post('signup-requests/:id/convert')
  @HttpCode(HttpStatus.OK)
  convertSignupRequestAction(
    @Param('id', UuidParamPipe) id: string,
    @Body() dto: ConvertSignupRequestDto,
    @Req() req: AdminRequest,
  ) {
    return this.convertSignupRequest.execute(id, dto.gymId, adminActorFrom(req, this.clientIp));
  }

  // ── Billing / payment verification ────────────────────────────────────────

  /** GET /admin/payments/pending — invoices awaiting manual verification. */
  @Get('payments/pending')
  pendingPayments() {
    return this.billing.listPendingPayments();
  }

  /** GET /admin/invoices — the full invoice ledger, paginated, newest first. */
  @Get('invoices')
  invoices(
    @Query() query: PageQueryDto,
  ) {
    return this.billing.listAllInvoices(query.page ?? 1, query.limit ?? 20);
  }

  /** POST /admin/invoices/:id/verify — confirm payment → activate the subscription. Records the signed-in admin. */
  @Post('invoices/:id/verify')
  @HttpCode(HttpStatus.OK)
  verifyPayment(@Param('id', UuidParamPipe) id: string, @Req() req: AdminRequest) {
    return this.markInvoicePaid.execute(id, adminActorFrom(req, this.clientIp));
  }

  /** POST /admin/invoices/:id/reject — reject the submitted reference; owner resubmits. */
  @Post('invoices/:id/reject')
  @HttpCode(HttpStatus.OK)
  rejectPaymentAction(
    @Param('id', UuidParamPipe) id: string,
    @Body() dto: RejectPaymentDto,
    @Req() req: AdminRequest,
  ) {
    return this.rejectPayment.execute(id, dto.reason, adminActorFrom(req, this.clientIp));
  }

  @Get('stats')
  stats() {
    return this.getStats.execute();
  }

  /** GET /admin/gyms?page&limit&search&status — newest first. */
  @Get('gyms')
  gyms(@Query() query: ListGymsQueryDto) {
    return this.listGyms.execute(query);
  }

  @Get('gyms/:id')
  gym(@Param('id', UuidParamPipe) id: string) {
    return this.getGymDetail.execute(id);
  }

  /** GET /admin/billing-plans — active billing plans a gym can be provisioned onto. */
  @Get('billing-plans')
  billingPlans() {
    return this.listBillingPlans.execute();
  }

  /** PATCH /admin/billing-plans/:id — set the plan's monthly AI allowances per gym, in dollars. */
  @Patch('billing-plans/:id')
  updateBillingPlanCaps(
    @Param('id', UuidParamPipe) id: string,
    @Body() dto: UpdateBillingPlanAiCapsDto,
    @Req() req: AdminRequest,
  ) {
    return this.updateBillingPlanAiCaps.execute(id, dto, adminActorFrom(req, this.clientIp));
  }

  @Post('gyms')
  @HttpCode(HttpStatus.CREATED)
  createGym(@Body() dto: CreateGymClientDto, @Req() req: AdminRequest) {
    return this.createGymClient.execute({
      gymName: dto.gymName,
      gymCode: dto.gymCode,
      ownerEmail: dto.ownerEmail,
      ownerFullName: dto.ownerFullName,
      planId: dto.planId,
      billingCycle: dto.billingCycle,
      trialDays: dto.trialDays,
    }, adminActorFrom(req, this.clientIp));
  }

  /** POST /admin/gyms/:id/extend-trial — grant a gym more trial days (or reopen a lapsed trial). */
  @Post('gyms/:id/extend-trial')
  @HttpCode(HttpStatus.OK)
  extendGymTrial(@Param('id', UuidParamPipe) gymId: string, @Body() dto: ExtendTrialDto, @Req() req: AdminRequest) {
    return this.extendTrial.execute(gymId, dto.days, adminActorFrom(req, this.clientIp));
  }

  @Patch('gyms/:id/status')
  @HttpCode(HttpStatus.OK)
  updateStatus(@Param('id', UuidParamPipe) id: string, @Body() dto: UpdateGymStatusDto, @Req() req: AdminRequest) {
    return this.updateGymStatus.execute(id, dto.status, adminActorFrom(req, this.clientIp));
  }

  @Post('gyms/:id/resend-invite')
  @HttpCode(HttpStatus.OK)
  resendGymOwnerInvite(@Param('id', UuidParamPipe) id: string, @Req() req: AdminRequest) {
    return this.resendInvite.execute(id, adminActorFrom(req, this.clientIp));
  }

  /** GET /admin/users?page&limit&search&gymId — newest first. */
  @Get('users')
  users(@Query() query: ListUsersQueryDto) {
    return this.listUsers.execute(query);
  }

  @Get('plans')
  plans() {
    return this.listPlans.execute();
  }

  @Post('plans')
  @HttpCode(HttpStatus.CREATED)
  createNewPlan(@Body() dto: CreatePlanDto, @Req() req: AdminRequest) {
    return this.createPlan.execute(dto, adminActorFrom(req, this.clientIp));
  }

  @Patch('plans/:id')
  @HttpCode(HttpStatus.OK)
  patchPlan(@Param('id', UuidParamPipe) id: string, @Body() dto: UpdatePlanDto, @Req() req: AdminRequest) {
    return this.updatePlan.execute(id, dto, adminActorFrom(req, this.clientIp));
  }

  @Delete('plans/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  removePlan(@Param('id', UuidParamPipe) id: string, @Req() req: AdminRequest) {
    return this.deletePlan.execute(id, adminActorFrom(req, this.clientIp));
  }
}
