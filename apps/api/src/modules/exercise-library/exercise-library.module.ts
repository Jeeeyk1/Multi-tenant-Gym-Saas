import { Module } from '@nestjs/common';
import { ExerciseLibraryRepository } from './infrastructure/persistence/exercise-library.repository';
import { ExerciseMediaUrls } from './application/exercise-media-urls';
import { LibraryExerciseLookup } from './application/library-exercise-lookup';
import { SearchExerciseLibraryUseCase } from './application/use-cases/search-exercise-library.use-case';
import { ResolveExerciseNamesUseCase } from './application/use-cases/resolve-exercise-names.use-case';
import { ExerciseLibraryController } from './presentation/controllers/exercise-library.controller';

@Module({
  controllers: [ExerciseLibraryController],
  providers: [
    ExerciseLibraryRepository,
    ExerciseMediaUrls,
    LibraryExerciseLookup,
    SearchExerciseLibraryUseCase,
    ResolveExerciseNamesUseCase,
  ],
  exports: [ExerciseMediaUrls, LibraryExerciseLookup],
})
export class ExerciseLibraryModule {}
