import type { ConfigService } from '@nestjs/config';
import { GetExerciseMediaUseCase } from './get-exercise-media.use-case';
import type { AiRepository } from '../../infrastructure/persistence/ai.repository';
import { MuscleGroup } from '../../../../common/enums';

const mockRepo = { getExerciseMedia: jest.fn() } as unknown as jest.Mocked<AiRepository>;

function useCase(baseUrl?: string) {
  const config = { get: () => baseUrl } as unknown as ConfigService;
  return new GetExerciseMediaUseCase(mockRepo, config);
}

describe('GetExerciseMediaUseCase', () => {
  beforeEach(() => jest.resetAllMocks());

  it('returns the muscle group and clip URL for a mapped exercise', async () => {
    mockRepo.getExerciseMedia.mockResolvedValue({ gifUrl: 'https://gif.test/a.gif', primaryMuscles: 'pectorals' });

    const result = await useCase('https://clips.test/v1/').execute('  Barbell Bench Press ');

    expect(mockRepo.getExerciseMedia).toHaveBeenCalledWith('barbell bench press');
    expect(result).toEqual({
      gifUrl: 'https://gif.test/a.gif',
      muscleGroup: MuscleGroup.CHEST,
      muscleClipUrl: 'https://clips.test/v1/chest.mp4',
    });
  });

  it('returns no clip for a target without a muscle group', async () => {
    mockRepo.getExerciseMedia.mockResolvedValue({ gifUrl: 'https://gif.test/b.gif', primaryMuscles: 'cardiovascular system' });

    const result = await useCase('https://clips.test/v1').execute('jumping jacks');

    expect(result).toEqual({ gifUrl: 'https://gif.test/b.gif', muscleGroup: null, muscleClipUrl: null });
  });

  it('returns no clip URL when clips are not configured', async () => {
    mockRepo.getExerciseMedia.mockResolvedValue({ gifUrl: 'https://gif.test/c.gif', primaryMuscles: 'delts' });

    const result = await useCase(undefined).execute('lateral raise');

    expect(result).toEqual({ gifUrl: 'https://gif.test/c.gif', muscleGroup: MuscleGroup.SHOULDERS, muscleClipUrl: null });
  });

  it('returns nulls for an unknown exercise', async () => {
    mockRepo.getExerciseMedia.mockResolvedValue(null);

    const result = await useCase('https://clips.test/v1').execute('made up move');

    expect(result).toEqual({ gifUrl: null, muscleGroup: null, muscleClipUrl: null });
  });
});
