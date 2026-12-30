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
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard';
import { MemberSelfGuard } from '../../../../common/guards/member-self.guard';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator';
import { IdempotencyInterceptor } from '../../../../common/idempotency/idempotency.interceptor';
import { ImageFilePipe, imageMimeFilter, PHOTO_FORMATS } from '../../../../common/uploads/image-file';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { WorkoutSuggestionUseCase } from '../../application/use-cases/workout-suggestion.use-case';
import { SwapWorkoutExerciseUseCase } from '../../application/use-cases/swap-workout-exercise.use-case';
import { MealSuggestionUseCase } from '../../application/use-cases/meal-suggestion.use-case';
import { AnalyseMealUseCase } from '../../application/use-cases/analyse-meal.use-case';
import { LogFoodUseCase } from '../../application/use-cases/log-food.use-case';
import { ListFoodLogsUseCase } from '../../application/use-cases/list-food-logs.use-case';
import { EditFoodLogUseCase } from '../../application/use-cases/edit-food-log.use-case';
import { UploadFoodPhotoUseCase } from '../../application/use-cases/upload-food-photo.use-case';
import { GetLatestWorkoutPlanUseCase } from '../../application/use-cases/get-latest-workout-plan.use-case';
import { GetLatestMealPlanUseCase } from '../../application/use-cases/get-latest-meal-plan.use-case';
import { GetExerciseInstructionsUseCase } from '../../application/use-cases/get-exercise-instructions.use-case';
import { GetExerciseMediaUseCase } from '../../application/use-cases/get-exercise-media.use-case';
import { GetMemberAiUsageUseCase } from '../../application/use-cases/get-member-ai-usage.use-case';
import { LogFoodDto, UpdateFoodLogDto } from '../dto/log-food.dto';
import { ExerciseInstructionsDto } from '../dto/exercise-instructions.dto';
import { AnalyseMealDto } from '../dto/analyse-meal.dto';
import { GenerateMealPlanDto } from '../dto/generate-meal-plan.dto';
import { GenerateWorkoutPlanDto } from '../dto/generate-workout-plan.dto';
import { SwapWorkoutExerciseDto } from '../dto/swap-workout-exercise.dto';
import { ListFoodLogsQueryDto } from '../dto/list-food-logs-query.dto';
import { ExerciseMediaQueryDto } from '../dto/exercise-media-query.dto';
import { singleFileLimits } from '../../../../common/uploads/upload-limits';
import { RequireActiveMembership } from '../../../members/application/require-active-membership.decorator';
import { UuidParamPipe } from '../../../../common/pipes/uuid-param.pipe';

@Controller('gyms/:gymId/members/:memberId')
@UseGuards(JwtAuthGuard, MemberSelfGuard)
export class AiController {
  constructor(
    private readonly workoutSuggestionUseCase: WorkoutSuggestionUseCase,
    private readonly swapWorkoutExerciseUseCase: SwapWorkoutExerciseUseCase,
    private readonly mealSuggestionUseCase: MealSuggestionUseCase,
    private readonly editFoodLogUseCase: EditFoodLogUseCase,
    private readonly analyseMealUseCase: AnalyseMealUseCase,
    private readonly logFoodUseCase: LogFoodUseCase,
    private readonly listFoodLogsUseCase: ListFoodLogsUseCase,
    private readonly uploadFoodPhotoUseCase: UploadFoodPhotoUseCase,
    private readonly getLatestWorkoutPlanUseCase: GetLatestWorkoutPlanUseCase,
    private readonly getLatestMealPlanUseCase: GetLatestMealPlanUseCase,
    private readonly getExerciseInstructionsUseCase: GetExerciseInstructionsUseCase,
    private readonly getExerciseMediaUseCase: GetExerciseMediaUseCase,
    private readonly getMemberAiUsageUseCase: GetMemberAiUsageUseCase,
  ) {}

  /** GET .../ai/usage — how much of each AI feature the member has left this month. */
  @Get('ai/usage')
  getAiUsage(@Param('gymId') gymId: string, @Param('memberId') memberId: string) {
    return this.getMemberAiUsageUseCase.execute(memberId, gymId);
  }

  @Get('ai/workout-plan')
  getWorkoutPlan(@Param('memberId') memberId: string) {
    return this.getLatestWorkoutPlanUseCase.execute(memberId);
  }

  @Get('ai/meal-plan')
  getMealPlan(@Param('memberId') memberId: string) {
    return this.getLatestMealPlanUseCase.execute(memberId);
  }

  @Get('ai/exercise-media')
  getExerciseMedia(@Query() query: ExerciseMediaQueryDto) {
    return this.getExerciseMediaUseCase.execute(query.name);
  }

  @Post('ai/exercise-instructions')
  @RequireActiveMembership()
  @HttpCode(HttpStatus.OK)
  getExerciseInstructions(
    @Param('gymId') gymId: string,
    @Param('memberId') memberId: string,
    @Body() dto: ExerciseInstructionsDto,
  ) {
    return this.getExerciseInstructionsUseCase.execute(dto.exerciseName, memberId, gymId);
  }

  @Post('ai/workout-suggestion')
  @RequireActiveMembership()
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(IdempotencyInterceptor)
  workoutSuggestion(
    @Param('gymId') gymId: string,
    @Param('memberId') memberId: string,
    @Body() dto: GenerateWorkoutPlanDto,
  ) {
    return this.workoutSuggestionUseCase.execute(memberId, gymId, dto);
  }

  @Post('ai/workout-exercise-swap')
  @RequireActiveMembership()
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(IdempotencyInterceptor)
  swapWorkoutExercise(
    @Param('gymId') gymId: string,
    @Param('memberId') memberId: string,
    @Body() dto: SwapWorkoutExerciseDto,
  ) {
    return this.swapWorkoutExerciseUseCase.execute(memberId, gymId, dto);
  }

  @Post('ai/meal-suggestion')
  @RequireActiveMembership()
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(IdempotencyInterceptor)
  mealSuggestion(
    @Param('gymId') gymId: string,
    @Param('memberId') memberId: string,
    @Body() dto: GenerateMealPlanDto,
  ) {
    return this.mealSuggestionUseCase.execute(memberId, gymId, {
      mode: dto.mode,
      targetCalories: dto.targetCalories,
      mealCount: dto.mealCount,
      targetProteinG: dto.targetProteinG,
      style: dto.style,
    });
  }

  /** Upload a food photo and get back its Cloudinary URL. */
  @Post('ai/food-photo')
  @RequireActiveMembership()
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('photo', {
      limits: singleFileLimits(10 * 1024 * 1024),
      fileFilter: imageMimeFilter(PHOTO_FORMATS),
    }),
  )
  uploadFoodPhoto(
    @Param('memberId') memberId: string,
    @UploadedFile(new ImageFilePipe(PHOTO_FORMATS)) file: Express.Multer.File,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.uploadFoodPhotoUseCase.execute(memberId, file.buffer, user.sub);
  }

  /** Analyse a meal — by photo URL (vision) or text description (text AI). */
  @Post('ai/analyse-meal')
  @RequireActiveMembership()
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(IdempotencyInterceptor)
  analyseMeal(
    @Param('gymId') gymId: string,
    @Param('memberId') memberId: string,
    @Body() dto: AnalyseMealDto,
  ) {
    if (!dto.photoUrl && !dto.description) {
      throw new BadRequestException('Either photoUrl or description is required');
    }
    return this.analyseMealUseCase.execute(memberId, gymId, {
      photoUrl: dto.photoUrl,
      description: dto.description,
    });
  }

  @Post('food-logs')
  @RequireActiveMembership()
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(IdempotencyInterceptor)
  logFood(
    @Param('gymId') gymId: string,
    @Param('memberId') memberId: string,
    @Body() dto: LogFoodDto,
  ) {
    return this.logFoodUseCase.execute(memberId, gymId, dto);
  }

  @Get('food-logs')
  listFoodLogs(
    @Param('gymId') gymId: string,
    @Param('memberId') memberId: string,
    @Query() query: ListFoodLogsQueryDto,
  ) {
    return this.listFoodLogsUseCase.execute(memberId, gymId, query.limit ?? 20, query.date);
  }

  /** PATCH .../food-logs/:logId — edit a meal from today or the last 30 days */
  @Patch('food-logs/:logId')
  @RequireActiveMembership()
  updateFoodLog(
    @Param('gymId') gymId: string,
    @Param('memberId') memberId: string,
    @Param('logId', UuidParamPipe) logId: string,
    @Body() dto: UpdateFoodLogDto,
    @CurrentUser() caller: AuthenticatedUser,
  ) {
    return this.editFoodLogUseCase.update(memberId, gymId, logId, dto, caller.sub);
  }

  /** DELETE .../food-logs/:logId — delete a meal from today or the last 30 days */
  @Delete('food-logs/:logId')
  @RequireActiveMembership()
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteFoodLog(
    @Param('gymId') gymId: string,
    @Param('memberId') memberId: string,
    @Param('logId', UuidParamPipe) logId: string,
    @CurrentUser() caller: AuthenticatedUser,
  ): Promise<void> {
    await this.editFoodLogUseCase.remove(memberId, gymId, logId, caller.sub);
  }
}
