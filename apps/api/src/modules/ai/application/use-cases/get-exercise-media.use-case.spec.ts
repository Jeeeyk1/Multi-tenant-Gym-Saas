import type { ConfigService } from '@nestjs/config';
import { GetExerciseMediaUseCase } from './get-exercise-media.use-case';
import { ExerciseMediaUrls } from '../../../exercise-library/application/exercise-media-urls';
import type { AiRepository } from '../../infrastructure/persistence/ai.repository';
import { MuscleGroup } from '../../../../common/enums';

const mockRepo = { findLibraryExercise: jest.fn() } as unknown as jest.Mocked<AiRepository>;

function useCase(clipsBaseUrl?: string, imagesBaseUrl?: string) {
  const values: Record<string, string | undefined> = {
    MUSCLE_CLIPS_BASE_URL: clipsBaseUrl,
    EXERCISE_IMAGES_BASE_URL: imagesBaseUrl,
  };
  const config = { get: (key: string) => values[key] } as unknown as ConfigService;
  return new GetExerciseMediaUseCase(mockRepo, new ExerciseMediaUrls(config));
}

describe('GetExerciseMediaUseCase', () => {
  beforeEach(() => jest.resetAllMocks());

  it('returns the muscle group and clip URL for a library exercise', async () => {
    mockRepo.findLibraryExercise.mockResolvedValue({ isCommon: false, muscleGroup: null, primaryMuscles: ['middle back'], imagePaths: [] });

    const result = await useCase('https://clips.test/v1/').execute('  Bent Over Barbell Row ');

    expect(mockRepo.findLibraryExercise).toHaveBeenCalledWith('bent over barbell row');
    expect(result).toEqual({ muscleGroup: MuscleGroup.MIDDLE_BACK, muscleClipUrl: 'https://clips.test/v1/middle_back.mp4', imageUrls: [] });
  });

  it('returns no clip for a muscle without a clip', async () => {
    mockRepo.findLibraryExercise.mockResolvedValue({ isCommon: false, muscleGroup: null, primaryMuscles: ['neck'], imagePaths: [] });

    const result = await useCase('https://clips.test/v1').execute('neck press');

    expect(result).toEqual({ muscleGroup: null, muscleClipUrl: null, imageUrls: [] });
  });

  it('returns no clip URL when clips are not configured', async () => {
    mockRepo.findLibraryExercise.mockResolvedValue({ isCommon: false, muscleGroup: null, primaryMuscles: ['shoulders'], imagePaths: [] });

    const result = await useCase(undefined).execute('cuban press');

    expect(result).toEqual({ muscleGroup: MuscleGroup.SHOULDERS, muscleClipUrl: null, imageUrls: [] });
  });

  it('returns nulls for an exercise outside the library, such as one from an older plan', async () => {
    mockRepo.findLibraryExercise.mockResolvedValue(null);

    const result = await useCase('https://clips.test/v1').execute('barbell bench press');

    expect(result).toEqual({ muscleGroup: null, muscleClipUrl: null, imageUrls: [] });
  });

  it('uses the detailed group of a common exercise', async () => {
    mockRepo.findLibraryExercise.mockResolvedValue({ isCommon: true, muscleGroup: 'side_delts', primaryMuscles: ['shoulders'], imagePaths: [] });

    const result = await useCase('https://clips.test/v1').execute('side lateral raise');

    expect(result).toEqual({ muscleGroup: MuscleGroup.SIDE_DELTS, muscleClipUrl: 'https://clips.test/v1/side_delts.mp4', imageUrls: [] });
  });

  it('returns no clip for a common exercise without one, such as a cardio machine', async () => {
    mockRepo.findLibraryExercise.mockResolvedValue({ isCommon: true, muscleGroup: null, primaryMuscles: ['quadriceps'], imagePaths: [] });

    const result = await useCase('https://clips.test/v1').execute('jogging, treadmill');

    expect(result).toEqual({ muscleGroup: null, muscleClipUrl: null, imageUrls: [] });
  });

  it('returns the exercise photos when photos are configured', async () => {
    mockRepo.findLibraryExercise.mockResolvedValue({
      isCommon: true,
      muscleGroup: 'side_delts',
      primaryMuscles: ['shoulders'],
      imagePaths: ['Side_Lateral_Raise/0.jpg', 'Side_Lateral_Raise/1.jpg'],
    });

    const result = await useCase(undefined, 'https://media.test/exercises/v1/').execute('side lateral raise');

    expect(result.imageUrls).toEqual([
      'https://media.test/exercises/v1/Side_Lateral_Raise/0.jpg',
      'https://media.test/exercises/v1/Side_Lateral_Raise/1.jpg',
    ]);
  });
});
