import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator';
import { ListWorkoutRoutinesUseCase } from '../../application/use-cases/list-workout-routines.use-case';
import { SaveWorkoutRoutineUseCase } from '../../application/use-cases/save-workout-routine.use-case';
import { DeleteWorkoutRoutineUseCase } from '../../application/use-cases/delete-workout-routine.use-case';
import { SaveWorkoutRoutineDto } from '../dto/save-workout-routine.dto';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { RequireActiveMembership } from '../../../members/application/require-active-membership.decorator';
import { UuidParamPipe } from '../../../../common/pipes/uuid-param.pipe';

/** A member's saved workouts ("routines"), e.g. "Push Day". Always the caller's own. */
@Controller('gyms/:gymId/workout-routines')
@UseGuards(JwtAuthGuard)
export class WorkoutRoutinesController {
  constructor(
    private readonly listRoutines: ListWorkoutRoutinesUseCase,
    private readonly saveRoutine: SaveWorkoutRoutineUseCase,
    private readonly deleteRoutine: DeleteWorkoutRoutineUseCase,
  ) {}

  @Get()
  list(@Param('gymId') gymId: string, @CurrentUser() caller: AuthenticatedUser) {
    return this.listRoutines.execute(gymId, caller);
  }

  @Post()
  @RequireActiveMembership()
  @HttpCode(HttpStatus.CREATED)
  create(@Param('gymId') gymId: string, @Body() dto: SaveWorkoutRoutineDto, @CurrentUser() caller: AuthenticatedUser) {
    return this.saveRoutine.create(gymId, dto, caller);
  }

  /** Replaces the routine's name and whole exercise list. */
  @Put(':routineId')
  @RequireActiveMembership()
  update(
    @Param('gymId') gymId: string,
    @Param('routineId', UuidParamPipe) routineId: string,
    @Body() dto: SaveWorkoutRoutineDto,
    @CurrentUser() caller: AuthenticatedUser,
  ) {
    return this.saveRoutine.update(gymId, routineId, dto, caller);
  }

  @Delete(':routineId')
  @RequireActiveMembership()
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('gymId') gymId: string,
    @Param('routineId', UuidParamPipe) routineId: string,
    @CurrentUser() caller: AuthenticatedUser,
  ): Promise<void> {
    await this.deleteRoutine.execute(gymId, routineId, caller);
  }
}
