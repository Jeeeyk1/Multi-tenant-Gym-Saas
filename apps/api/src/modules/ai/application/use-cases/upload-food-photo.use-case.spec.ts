import { UploadFoodPhotoUseCase } from './upload-food-photo.use-case';
import { PHOTO_MAX_SIZE, type StoragePort } from '../../../../common/adapters/storage/storage.port';
import { foodPhotoFolder } from '../food-photo';

const storage = { uploadImage: jest.fn() } as unknown as jest.Mocked<StoragePort>;
const uploadLimits = { assertCanUpload: jest.fn() };

describe('UploadFoodPhotoUseCase', () => {
  const useCase = new UploadFoodPhotoUseCase(storage, uploadLimits as never);

  beforeEach(() => {
    jest.clearAllMocks();
    uploadLimits.assertCanUpload.mockResolvedValue(undefined);
  });

  it("stores the photo in the member's own folder, the one meal logging later accepts", async () => {
    storage.uploadImage.mockResolvedValue({ url: 'https://img/members/member-1/food-logs/a.jpg', publicId: 'a' } as never);

    await expect(useCase.execute('member-1', Buffer.from('jpg'), 'user-1')).resolves.toEqual({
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

    await expect(useCase.execute('member-1', Buffer.from('jpg'), 'user-1')).rejects.toThrow('storage down');
  });

  it("refuses over the uploader's quota without storing anything", async () => {
    uploadLimits.assertCanUpload.mockRejectedValue(Object.assign(new Error('limit'), { code: 'UPLOAD_LIMIT_REACHED' }));
    await expect(useCase.execute('member-1', Buffer.from('jpg'), 'user-1')).rejects.toMatchObject({ code: 'UPLOAD_LIMIT_REACHED' });
    expect(uploadLimits.assertCanUpload).toHaveBeenCalledWith('food-photo', 'user-1');
    expect(storage.uploadImage).not.toHaveBeenCalled();
  });
});
