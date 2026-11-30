import type { ConfigService } from '@nestjs/config';
import { GetExerciseMediaUseCase } from './get-exercise-media.use-case';
import type { AiRepository } from '../../infrastructure/persistence/ai.repository';
import { MuscleGroup } from '../../../../common/enums';

const mockRepo = { findLibraryExercise: jest.fn() } as unknown as jest.Mocked<AiRepository>;

function useCase(baseUrl?: string) {
  const config = { get: () => baseUrl } as unknown as ConfigService;
  return new GetExerciseMediaUseCase(mockRepo, config);
}

describe('GetExerciseMediaUseCase', () => {
  beforeEach(() => jest.resetAllMocks());

  it('returns the muscle group and clip URL for a library exercise', async () => {
    mockRepo.findLibraryExercise.mockResolvedValue({ primaryMuscles: ['middle back'] });

    const result = await useCase('https://clips.test/v1/').execute('  Bent Over Barbell Row ');

    expect(mockRepo.findLibraryExercise).toHaveBeenCalledWith('bent over barbell row');
    expect(result).toEqual({ muscleGroup: MuscleGroup.MIDDLE_BACK, muscleClipUrl: 'https://clips.test/v1/middle_back.mp4' });
  });

  it('returns no clip for a muscle without a clip', async () => {
    mockRepo.findLibraryExercise.mockResolvedValue({ primaryMuscles: ['neck'] });

    const result = await useCase('https://clips.test/v1').execute('neck press');

    expect(result).toEqual({ muscleGroup: null, muscleClipUrl: null });
  });

  it('returns no clip URL when clips are not configured', async () => {
    mockRepo.findLibraryExercise.mockResolvedValue({ primaryMuscles: ['shoulders'] });

    const result = await useCase(undefined).execute('side lateral raise');

    expect(result).toEqual({ muscleGroup: MuscleGroup.SHOULDERS, muscleClipUrl: null });
  });

  it('returns nulls for an exercise outside the library, such as one from an older plan', async () => {
    mockRepo.findLibraryExercise.mockResolvedValue(null);

    const result = await useCase('https://clips.test/v1').execute('barbell bench press');

    expect(result).toEqual({ muscleGroup: null, muscleClipUrl: null });
  });
});
