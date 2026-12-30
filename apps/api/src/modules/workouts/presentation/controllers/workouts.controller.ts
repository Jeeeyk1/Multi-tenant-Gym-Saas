import { PageQueryDto } from '../../../../common/dto/pagination-query.dto';
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator';
import { LogWorkoutSessionUseCase } from '../../application/use-cases/log-workout-session.use-case';
import { ListWorkoutSessionsUseCase } from '../../application/use-cases/list-workout-sessions.use-case';
import { GetWorkoutSummaryUseCase } from '../../application/use-cases/get-workout-summary.use-case';
import { GetWorkoutSessionUseCase } from '../../application/use-cases/get-workout-session.use-case';
import { GetLastSetsUseCase } from '../../application/use-cases/get-last-sets.use-case';
import { GetWorkoutCalendarUseCase } from '../../application/use-cases/get-workout-calendar.use-case';
import { LogWorkoutSessionDto } from '../dto/log-workout-session.dto';
import { LastSetsQueryDto } from '../dto/last-sets-query.dto';
import { CalendarMonthQueryDto } from '../../../../common/dto/calendar-month-query.dto';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { RequireActiveMembership } from '../../../members/application/require-active-membership.decorator';
import { UuidParamPipe } from '../../../../common/pipes/uuid-param.pipe';

@Controller('gyms/:gymId/workout-sessions')
@UseGuards(JwtAuthGuard)
export class WorkoutsController {
  constructor(
    private readonly logSession: LogWorkoutSessionUseCase,
    private readonly listSessions: ListWorkoutSessionsUseCase,
    private readonly getSummary: GetWorkoutSummaryUseCase,
    private readonly getSession: GetWorkoutSessionUseCase,
    private readonly getLastSets: GetLastSetsUseCase,
    private readonly getCalendar: GetWorkoutCalendarUseCase,
  ) {}

  /** POST /gyms/:gymId/workout-sessions — member saves a completed session, with its sets when logged */
  @Post()
  @RequireActiveMembership()
  @HttpCode(HttpStatus.CREATED)
  async log(
    @Param('gymId') gymId: string,
    @Body() dto: LogWorkoutSessionDto,
    @CurrentUser() caller: AuthenticatedUser,
  ) {
    return this.logSession.execute(gymId, dto, caller);
  }

  /** GET /gyms/:gymId/workout-sessions/summary — all-time totals for the member's own sessions */
  @Get('summary')
  async summary(@Param('gymId') gymId: string, @CurrentUser() caller: AuthenticatedUser) {
    return this.getSummary.execute(gymId, caller);
  }

  /** GET /gyms/:gymId/workout-sessions/last-sets?exerciseIds=a,b — the member's sets from last time per exercise */
  @Get('last-sets')
  async lastSets(
    @Param('gymId') gymId: string,
    @Query() query: LastSetsQueryDto,
    @CurrentUser() caller: AuthenticatedUser,
  ) {
    return this.getLastSets.execute(gymId, query.exerciseIds, caller);
  }

  /** GET /gyms/:gymId/workout-sessions/calendar?month=YYYY-MM — the member's training days in a month */
  @Get('calendar')
  async calendar(
    @Param('gymId') gymId: string,
    @Query() query: CalendarMonthQueryDto,
    @CurrentUser() caller: AuthenticatedUser,
  ) {
    return this.getCalendar.execute(gymId, query.month, caller);
  }

  /** GET /gyms/:gymId/workout-sessions/:sessionId — one of the member's sessions with its sets */
  @Get(':sessionId')
  async detail(
    @Param('gymId') gymId: string,
    @Param('sessionId', UuidParamPipe) sessionId: string,
    @CurrentUser() caller: AuthenticatedUser,
  ) {
    return this.getSession.execute(gymId, sessionId, caller);
  }

  /** GET /gyms/:gymId/workout-sessions?page=1&limit=20 — member's own session history */
  @Get()
  async list(
    @Param('gymId') gymId: string,
    @Query() query: PageQueryDto,
    @CurrentUser() caller: AuthenticatedUser,
  ) {
    return this.listSessions.execute(gymId, query.page ?? 1, query.limit ?? 20, caller);
  }
}
