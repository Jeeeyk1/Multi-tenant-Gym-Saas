import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { LimitQueryDto } from '../../../../common/dto/pagination-query.dto';
import { IdempotencyInterceptor } from '../../../../common/idempotency/idempotency.interceptor';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator';
import { RenewMembershipUseCase } from '../../application/use-cases/renew-membership.use-case';
import { ListRenewalsUseCase } from '../../application/use-cases/list-renewals.use-case';
import { RenewMembershipDto } from '../dto/renew-membership.dto';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

@Controller('gyms/:gymId/members/:memberId')
@UseGuards(JwtAuthGuard)
export class RenewalsController {
  constructor(
    private readonly renewMembershipUseCase: RenewMembershipUseCase,
    private readonly listRenewalsUseCase: ListRenewalsUseCase,
  ) {}

  /**
   * POST /gyms/:gymId/members/:memberId/renew
   * Process a membership renewal. Requires members.renew permission.
   */
  @Post('renew')
  @HttpCode(HttpStatus.CREATED)
  // A retried submit with the same Idempotency-Key replays the first answer instead of paying twice.
  @UseInterceptors(IdempotencyInterceptor)
  renew(
    @Param('gymId') gymId: string,
    @Param('memberId') memberId: string,
    @Body() dto: RenewMembershipDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.renewMembershipUseCase.execute(gymId, memberId, {
      planId: dto.planId,
      amountPaid: dto.amountPaid,
      paymentMethod: dto.paymentMethod,
      notes: dto.notes,
    }, user);
  }

  /**
   * GET /gyms/:gymId/members/:memberId/renewals?limit=50
   * A member's renewal history, newest first (at most 200). Requires members.details.
   */
  @Get('renewals')
  listRenewals(
    @Param('gymId') gymId: string,
    @Param('memberId') memberId: string,
    @Query() query: LimitQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.listRenewalsUseCase.execute(gymId, memberId, user, query.limit);
  }
}
