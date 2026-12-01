import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator';
import { DeloadWeeksUseCase } from '../../application/use-cases/deload-weeks.use-case';
import { MarkDeloadWeekDto } from '../dto/mark-deload-week.dto';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

/** A member's deload weeks (planned lighter weeks that pause the overload streak). Always the caller's own. */
@Controller('gyms/:gymId/deload-weeks')
@UseGuards(JwtAuthGuard)
export class DeloadWeeksController {
  constructor(private readonly deloads: DeloadWeeksUseCase) {}

  @Get()
  list(@Param('gymId') gymId: string, @CurrentUser() caller: AuthenticatedUser) {
    return this.deloads.list(gymId, caller);
  }

  /** POST { week: CURRENT | PREVIOUS } — mark this week or last week. */
  @Post()
  mark(@Param('gymId') gymId: string, @Body() dto: MarkDeloadWeekDto, @CurrentUser() caller: AuthenticatedUser) {
    return this.deloads.mark(gymId, dto.week, caller);
  }

  /** DELETE .../deload-weeks/current — unmark this week. */
  @Delete('current')
  unmarkCurrent(@Param('gymId') gymId: string, @CurrentUser() caller: AuthenticatedUser) {
    return this.deloads.unmarkCurrent(gymId, caller);
  }
}
