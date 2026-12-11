import { UploadLimits } from '../../common/uploads/upload-limits';
import { Module } from '@nestjs/common';
import { AiProviderModule } from '../../common/adapters/ai/ai-provider.module';
import { VisionProviderModule } from '../../common/adapters/ai/vision-provider.module';
import { StorageModule } from '../../common/adapters/storage/storage.module';
import { AiRepository } from './infrastructure/persistence/ai.repository';
import { ExerciseLibraryModule } from '../exercise-library/exercise-library.module';
import { BadgesModule } from '../badges/badges.module';
import { WorkoutSuggestionUseCase } from './application/use-cases/workout-suggestion.use-case';
import { SwapWorkoutExerciseUseCase } from './application/use-cases/swap-workout-exercise.use-case';
import { MealSuggestionUseCase } from './application/use-cases/meal-suggestion.use-case';
import { AnalyseMealUseCase } from './application/use-cases/analyse-meal.use-case';
import { LogFoodUseCase } from './application/use-cases/log-food.use-case';
import { EditFoodLogUseCase } from './application/use-cases/edit-food-log.use-case';
import { ListFoodLogsUseCase } from './application/use-cases/list-food-logs.use-case';
import { UploadFoodPhotoUseCase } from './application/use-cases/upload-food-photo.use-case';
import { GetLatestWorkoutPlanUseCase } from './application/use-cases/get-latest-workout-plan.use-case';
import { GetLatestMealPlanUseCase } from './application/use-cases/get-latest-meal-plan.use-case';
import { GetExerciseInstructionsUseCase } from './application/use-cases/get-exercise-instructions.use-case';
import { GetExerciseMediaUseCase } from './application/use-cases/get-exercise-media.use-case';
import { MemberAiLimitsService } from './application/member-ai-limits.service';
import { GetMemberAiUsageUseCase } from './application/use-cases/get-member-ai-usage.use-case';
import { AiController } from './presentation/controllers/ai.controller';
import { AiUsageModule } from '../ai-usage/ai-usage.module';
import { RateLimiterService } from '../../common/rate-limiter/rate-limiter.service';
import { AiCoachRepository } from './infrastructure/persistence/ai-coach.repository';
import { SendCoachMessageUseCase } from './application/use-cases/coach/send-coach-message.use-case';
import {
  DeleteCoachConversationUseCase,
  GetCoachConversationUseCase,
  ListCoachConversationsUseCase,
  RenameCoachConversationUseCase,
} from './application/use-cases/coach/coach-conversations.use-cases';
import { AiCoachController } from './presentation/controllers/ai-coach.controller';

@Module({
  imports: [AiProviderModule, VisionProviderModule, StorageModule, AiUsageModule, ExerciseLibraryModule, BadgesModule],
  controllers: [AiController, AiCoachController],
  providers: [
    AiRepository,
    MemberAiLimitsService,
    GetMemberAiUsageUseCase,
    WorkoutSuggestionUseCase,
    SwapWorkoutExerciseUseCase,
    MealSuggestionUseCase,
    AnalyseMealUseCase,
    LogFoodUseCase,
    EditFoodLogUseCase,
    ListFoodLogsUseCase,
    UploadFoodPhotoUseCase,
    GetLatestWorkoutPlanUseCase,
    GetLatestMealPlanUseCase,
    GetExerciseInstructionsUseCase,
    GetExerciseMediaUseCase,
    RateLimiterService,
    UploadLimits,
    AiCoachRepository,
    SendCoachMessageUseCase,
    ListCoachConversationsUseCase,
    GetCoachConversationUseCase,
    RenameCoachConversationUseCase,
    DeleteCoachConversationUseCase,
  ],
})
export class AiModule {}
