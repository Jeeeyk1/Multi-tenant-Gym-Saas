import { SearchExerciseLibraryUseCase } from './search-exercise-library.use-case';
import { ExerciseMediaUrls } from '../exercise-media-urls';
import type { ConfigService } from '@nestjs/config';
import type { ExerciseLibraryRepository } from '../../infrastructure/persistence/exercise-library.repository';

const repo = { search: jest.fn() } as unknown as jest.Mocked<ExerciseLibraryRepository>;
const config = {
  get: jest.fn((key: string) => (key === 'EXERCISE_IMAGES_BASE_URL' ? 'https://img.test/ex/' : undefined)),
} as unknown as ConfigService;

const row = {
  id: 'barbell-squat',
  name: 'Barbell Squat',
  category: 'strength',
  level: 'intermediate',
  equipment: 'barbell',
  primaryMuscles: ['quadriceps'],
  isCommon: true,
  muscleGroup: null,
  imagePaths: ['barbell-squat/0.jpg'],
};

describe('SearchExerciseLibraryUseCase', () => {
  const useCase = new SearchExerciseLibraryUseCase(repo, new ExerciseMediaUrls(config));

  beforeEach(() => {
    jest.clearAllMocks();
    repo.search.mockResolvedValue({ items: [row], total: 41 } as never);
  });

  it('pages the search and returns views with image links', async () => {
    const result = await useCase.execute({ search: '  squat ', category: 'strength', page: 3, limit: 20 });

    expect(repo.search).toHaveBeenCalledWith({
      search: 'squat',
      primaryMuscle: undefined,
      category: 'strength',
      skip: 40,
      take: 20,
    });
    expect(result.meta).toEqual({ total: 41, page: 3, limit: 20 });
    expect(result.data[0]).toMatchObject({
      id: 'barbell-squat',
      imageUrls: ['https://img.test/ex/barbell-squat/0.jpg'],
      muscleClipUrl: null,
    });
  });

  it('treats a blank search as no search', async () => {
    await useCase.execute({ search: '   ', page: 1, limit: 10 });
    expect(repo.search).toHaveBeenCalledWith(expect.objectContaining({ search: undefined, skip: 0, take: 10 }));
  });
});
