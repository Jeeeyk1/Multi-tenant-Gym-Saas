import type { ConfigService } from '@nestjs/config';
import { ResolveExerciseNamesUseCase } from './resolve-exercise-names.use-case';
import { ExerciseMediaUrls } from '../exercise-media-urls';
import type { ExerciseLibraryRepository } from '../../infrastructure/persistence/exercise-library.repository';

const mockRepo = { findByNormalizedNames: jest.fn() } as unknown as jest.Mocked<ExerciseLibraryRepository>;
const config = { get: () => undefined } as unknown as ConfigService;

describe('ResolveExerciseNamesUseCase', () => {
  const useCase = new ResolveExerciseNamesUseCase(mockRepo, new ExerciseMediaUrls(config));

  it('matches names case-insensitively and returns null for names outside the library', async () => {
    mockRepo.findByNormalizedNames.mockResolvedValue([
      {
        id: 'raise-id',
        name: 'Side Lateral Raise',
        normalizedName: 'side lateral raise',
        category: 'STRENGTH',
        level: 'BEGINNER',
        equipment: 'dumbbell',
        primaryMuscles: ['shoulders'],
        isCommon: true,
        muscleGroup: 'side_delts',
        imagePaths: [],
      },
    ]);

    const result = await useCase.execute(['Side lateral raise', 'Barbell Bench Press']);

    expect(mockRepo.findByNormalizedNames).toHaveBeenCalledWith(['side lateral raise', 'barbell bench press']);
    expect(result).toEqual([
      { name: 'Side lateral raise', exercise: expect.objectContaining({ id: 'raise-id', muscleGroup: 'side_delts' }) },
      { name: 'Barbell Bench Press', exercise: null },
    ]);
  });
});
