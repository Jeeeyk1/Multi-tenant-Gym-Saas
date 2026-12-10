import { UploadFoodPhotoUseCase } from './upload-food-photo.use-case';
import { PHOTO_MAX_SIZE, type StoragePort } from '../../../../common/adapters/storage/storage.port';
import { foodPhotoFolder } from '../food-photo';

const storage = { uploadImage: jest.fn() } as unknown as jest.Mocked<StoragePort>;

describe('UploadFoodPhotoUseCase', () => {
  const useCase = new UploadFoodPhotoUseCase(storage);

  beforeEach(() => jest.clearAllMocks());

  it("stores the photo in the member's own folder, the one meal logging later accepts", async () => {
    storage.uploadImage.mockResolvedValue({ url: 'https://img/members/member-1/food-logs/a.jpg', publicId: 'a' } as never);

    await expect(useCase.execute('member-1', Buffer.from('jpg'))).resolves.toEqual({
      url: 'https://img/members/member-1/food-logs/a.jpg',
    });
    expect(storage.uploadImage).toHaveBeenCalledWith(expect.any(Buffer), {
      folder: 'members/member-1/food-logs',
      maxSize: PHOTO_MAX_SIZE,
    });
    expect(foodPhotoFolder('member-1')).toBe('members/member-1/food-logs');
  });

  it('passes a storage failure on to the caller', async () => {
    storage.uploadImage.mockRejectedValue(new Error('storage down'));

    await expect(useCase.execute('member-1', Buffer.from('jpg'))).rejects.toThrow('storage down');
  });
});
