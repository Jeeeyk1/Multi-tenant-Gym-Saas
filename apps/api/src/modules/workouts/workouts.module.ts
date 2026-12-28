import { Module } from '@nestjs/common';
import { RateLimiterService } from '../../common/rate-limiter/rate-limiter.service';
import { WorkoutsRepository } from './infrastructure/persistence/workouts.repository';
import { LogWorkoutSessionUseCase } from './application/use-cases/log-workout-session.use-case';
import { ListWorkoutSessionsUseCase } from './application/use-cases/list-workout-sessions.use-case';
import { GetWorkoutSummaryUseCase } from './application/use-cases/get-workout-summary.use-case';
import { GetWorkoutSessionUseCase } from './application/use-cases/get-workout-session.use-case';
import { GetLastSetsUseCase } from './application/use-cases/get-last-sets.use-case';
import { GetWorkoutCalendarUseCase } from './application/use-cases/get-workout-calendar.use-case';
import { DeloadWeeksUseCase } from './application/use-cases/deload-weeks.use-case';
import { DeloadWeeksController } from './presentation/controllers/deload-weeks.controller';
import { ListWorkoutRoutinesUseCase } from './application/use-cases/list-workout-routines.use-case';
import { SaveWorkoutRoutineUseCase } from './application/use-cases/save-workout-routine.use-case';
import { DeleteWorkoutRoutineUseCase } from './application/use-cases/delete-workout-routine.use-case';
import { WorkoutsController } from './presentation/controllers/workouts.controller';
import { WorkoutRoutinesController } from './presentation/controllers/workout-routines.controller';
import { BadgesModule } from '../badges/badges.module';
import { ExerciseLibraryModule } from '../exercise-library/exercise-library.module';

@Module({
  imports: [BadgesModule, ExerciseLibraryModule],
  controllers: [WorkoutsController, WorkoutRoutinesController, DeloadWeeksController],
  providers: [
    WorkoutsRepository,
    LogWorkoutSessionUseCase,
    ListWorkoutSessionsUseCase,
    GetWorkoutSummaryUseCase,
    GetWorkoutSessionUseCase,
    GetLastSetsUseCase,
    GetWorkoutCalendarUseCase,
    DeloadWeeksUseCase,
    ListWorkoutRoutinesUseCase,
    SaveWorkoutRoutineUseCase,
    DeleteWorkoutRoutineUseCase,
    RateLimiterService,
  ],
})
export class WorkoutsModule {}
