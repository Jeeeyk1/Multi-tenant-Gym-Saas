import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard';
import { SearchExerciseLibraryUseCase } from '../../application/use-cases/search-exercise-library.use-case';
import { ResolveExerciseNamesUseCase } from '../../application/use-cases/resolve-exercise-names.use-case';
import { SearchExerciseLibraryDto } from '../dto/search-exercise-library.dto';
import { ResolveExerciseNamesDto } from '../dto/resolve-exercise-names.dto';

/** The global exercise library. Not gym data, so any signed-in user may read it. */
@Controller('exercise-library')
@UseGuards(JwtAuthGuard)
export class ExerciseLibraryController {
  constructor(
    private readonly searchLibrary: SearchExerciseLibraryUseCase,
    private readonly resolveNames: ResolveExerciseNamesUseCase,
  ) {}

  /** GET /exercise-library?search=&primaryMuscle=&category=&page=&limit= */
  @Get()
  search(@Query() query: SearchExerciseLibraryDto) {
    return this.searchLibrary.execute(query);
  }

  /** POST /exercise-library/resolve — library exercise for each name, e.g. an AI plan day's exercises */
  @Post('resolve')
  @HttpCode(HttpStatus.OK)
  resolve(@Body() dto: ResolveExerciseNamesDto) {
    return this.resolveNames.execute(dto.names);
  }
}
