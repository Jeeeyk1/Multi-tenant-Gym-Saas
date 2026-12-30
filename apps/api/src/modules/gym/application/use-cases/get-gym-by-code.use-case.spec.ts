import { GetGymByCodeUseCase } from './get-gym-by-code.use-case';
import { NotFoundError } from '../../../../common/errors';
import type { GymRepository } from '../../infrastructure/persistence/gym.repository';

const mockRepo = {
  findBrandingByCode: jest.fn(),
} as unknown as GymRepository;

describe('GetGymByCodeUseCase', () => {
  let useCase: GetGymByCodeUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new GetGymByCodeUseCase(mockRepo);
  });

  it('returns only the name and branding when the code exists', async () => {
    (mockRepo.findBrandingByCode as jest.Mock).mockResolvedValue({
      name: 'Iron Gym',
      code: 'RNGYM2K9PX1Q',
      profile: { logoUrl: 'https://cdn.example/logo.png', primaryColor: '#112233', secondaryColor: null },
    });

    await expect(useCase.execute('RNGYM2K9PX1Q')).resolves.toEqual({
      name: 'Iron Gym',
      code: 'RNGYM2K9PX1Q',
      logoUrl: 'https://cdn.example/logo.png',
      primaryColor: '#112233',
      secondaryColor: null,
    });
  });

  it('answers null branding for a gym without a profile', async () => {
    (mockRepo.findBrandingByCode as jest.Mock).mockResolvedValue({ name: 'Iron Gym', code: 'IRON', profile: null });

    await expect(useCase.execute('IRON')).resolves.toEqual({
      name: 'Iron Gym',
      code: 'IRON',
      logoUrl: null,
      primaryColor: null,
      secondaryColor: null,
    });
  });

  it('throws NotFoundError when code does not exist', async () => {
    (mockRepo.findBrandingByCode as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('UNKNOWN123456')).rejects.toThrow(NotFoundError);
  });
});
