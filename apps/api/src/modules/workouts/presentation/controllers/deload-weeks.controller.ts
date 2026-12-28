import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator';
import { DeloadWeeksUseCase } from '../../application/use-cases/deload-weeks.use-case';
import { MarkDeloadWeekDto } from '../dto/mark-deload-week.dto';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { RequireActiveMembership } from '../../../members/application/require-active-membership.decorator';

/** A member's deload weeks (planned lighter weeks that pause the overload streak). Always the caller's own. */
@Controller('gyms/:gymId/deload-weeks')
@UseGuards(JwtAuthGuard)
export class DeloadWeeksController {
  constructor(private readonly deloads: DeloadWeeksUseCase) {}

  @Get()
  list(@Param('gymId') gymId: string, @CurrentUser() caller: AuthenticatedUser) {
    return this.deloads.list(gymId, caller);
  }

  /** POST { weekStart } — mark this week or last week (by its Monday). */
  @Post()
  @RequireActiveMembership()
  mark(@Param('gymId') gymId: string, @Body() dto: MarkDeloadWeekDto, @CurrentUser() caller: AuthenticatedUser) {
    return this.deloads.mark(gymId, dto.weekStart, caller);
  }

  /** DELETE .../deload-weeks/:weekStart — unmark this week (by its Monday). */
  @Delete(':weekStart')
  @RequireActiveMembership()
  unmark(@Param('gymId') gymId: string, @Param('weekStart') weekStart: string, @CurrentUser() caller: AuthenticatedUser) {
    // Compared with this week's Monday; anything else is refused, so no other validation is needed.
    return this.deloads.unmark(gymId, weekStart, caller);
  }
}
