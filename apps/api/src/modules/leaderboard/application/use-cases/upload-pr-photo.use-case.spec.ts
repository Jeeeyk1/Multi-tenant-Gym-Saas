import { UploadPrPhotoUseCase } from './upload-pr-photo.use-case';
import { Permission } from '../../../../common/enums';
import type { StoragePort } from '../../../../common/adapters/storage/storage.port';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

describe('UploadPrPhotoUseCase', () => {
  const storage = { uploadImage: jest.fn() };
  const useCase = new UploadPrPhotoUseCase(storage as unknown as StoragePort, { assertCanUpload: jest.fn().mockResolvedValue(undefined) } as never);
  const caller = (permissions: string[]) =>
    ({ type: 'gym', sub: 'u1', gymId: 'gym-1', roles: [], permissions }) as AuthenticatedUser;

  beforeEach(() => {
    jest.clearAllMocks();
    storage.uploadImage.mockResolvedValue({ url: 'https://img/x.jpg', publicId: 'x' });
  });

  it.each([[Permission.LEADERBOARD_SUBMIT_SELF], [Permission.LEADERBOARD_SUBMIT], [Permission.LEADERBOARD_REVIEW]])('stores the photo for a caller with %s', async (p) => {
    await expect(useCase.execute('gym-1', Buffer.from('x'), caller([p]))).resolves.toEqual({ url: 'https://img/x.jpg' });
    expect(storage.uploadImage).toHaveBeenCalledWith(expect.any(Buffer), { folder: 'gyms/gym-1/leaderboard/u1', maxSize: 1600 });
  });

  it('refuses a caller who may not submit PRs, without storing anything', async () => {
    await expect(useCase.execute('gym-1', Buffer.from('x'), caller([Permission.CHECKINS_SELF]))).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    expect(storage.uploadImage).not.toHaveBeenCalled();
  });

  it('refuses another gym', async () => {
    await expect(useCase.execute('gym-2', Buffer.from('x'), caller([Permission.LEADERBOARD_SUBMIT]))).rejects.toMatchObject({
      statusCode: 403,
    });
  });
});
