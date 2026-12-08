import type { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import { CloudinaryAdapter, isUnderFolder, publicIdFromUrl, uploadPublicId } from './cloudinary.adapter';

describe('publicIdFromUrl', () => {
  it('reads the public id from one of our delivery URLs', () => {
    expect(publicIdFromUrl('https://res.cloudinary.com/fitops/image/upload/v1712345/gym-saas/prs/abc123.jpg', 'fitops')).toBe(
      'gym-saas/prs/abc123',
    );
    expect(publicIdFromUrl('https://res.cloudinary.com/fitops/image/upload/gym-saas/food/x.png', 'fitops')).toBe('gym-saas/food/x');
  });

  it('ignores URLs that are not ours', () => {
    expect(publicIdFromUrl('https://res.cloudinary.com/someone-else/image/upload/v1/a.jpg', 'fitops')).toBeNull();
    expect(publicIdFromUrl('https://evil.example/fitops/image/upload/a.jpg', 'fitops')).toBeNull();
    expect(publicIdFromUrl('http://res.cloudinary.com/fitops/image/upload/a.jpg', 'fitops')).toBeNull();
    expect(publicIdFromUrl('not a url', 'fitops')).toBeNull();
    expect(publicIdFromUrl('https://res.cloudinary.com/fitops/image/upload/a.jpg', '')).toBeNull();
  });
});

describe('isUnderFolder', () => {
  it('matches only inside the folder', () => {
    expect(isUnderFolder('members/m1/food-logs/a', ['members/m1'])).toBe(true);
    expect(isUnderFolder('members/m10/food-logs/a', ['members/m1'])).toBe(false);
    expect(isUnderFolder('gym-saas/logos/x', ['members/m1', 'gyms/g1/leaderboard'])).toBe(false);
    expect(isUnderFolder('gyms/g1/leaderboard/p', ['members/m1', 'gyms/g1/leaderboard/'])).toBe(true);
  });
});

describe('uploadPublicId', () => {
  it('puts the folder in the public id, so it works in fixed and dynamic folder mode', () => {
    expect(uploadPublicId('gym-saas/logos', 'gym-1-logo')).toBe('gym-saas/logos/gym-1-logo');
    expect(uploadPublicId('members/m1/food-logs/')).toMatch(/^members\/m1\/food-logs\/[0-9a-f-]{36}$/);
  });
});

describe('CloudinaryAdapter', () => {
  const config = { get: (key: string) => (key === 'CLOUDINARY_CLOUD_NAME' ? 'fitops' : undefined) } as unknown as ConfigService;
  const adapter = new CloudinaryAdapter(config);
  const folders = ['members/m1/food-logs'];
  const base = 'https://res.cloudinary.com/fitops/image/upload';

  afterEach(() => jest.restoreAllMocks());

  describe('ownImageUrl', () => {
    it('returns the standard URL for our https URLs inside the folders', () => {
      expect(adapter.ownImageUrl(`${base}/v17/members/m1/food-logs/a_b-1.jpg`, folders)).toBe(`${base}/v17/members/m1/food-logs/a_b-1.jpg`);
      expect(adapter.ownImageUrl(`${base}/members/m1/food-logs/a.PNG`, folders)).toBe(`${base}/members/m1/food-logs/a.png`);
    });

    it('drops the query, fragment and explicit default port the client sent', () => {
      const url = 'https://res.cloudinary.com:443/fitops/image/upload/v17/members/m1/food-logs/a.jpg?x=1#frag';
      expect(adapter.ownImageUrl(url, folders)).toBe(`${base}/v17/members/m1/food-logs/a.jpg`);
    });

    it.each([
      ['another member', `${base}/v17/members/m2/food-logs/a.jpg`],
      ['another account', 'https://res.cloudinary.com/other/image/upload/v17/members/m1/food-logs/a.jpg'],
      ['http', 'http://res.cloudinary.com/fitops/image/upload/members/m1/food-logs/a.jpg'],
      ['another host', 'https://evil.example/fitops/image/upload/members/m1/food-logs/a.jpg'],
      ['encoded ..', `${base}/members/m1/food-logs/..%2F..%2Fm2%2Fa.jpg`],
      ['encoded backslash', `${base}/members/m1/food-logs/a%5C..%5Cb.jpg`],
      ['NUL byte', `${base}/members/m1/food-logs/a%00.jpg`],
      ['unicode', `${base}/members/m1/food-logs/caf%C3%A9.jpg`],
      ['malformed escape', `${base}/members/m1/food-logs/%E0%A4.jpg`],
      ['folder in other case', `${base}/Members/m1/Food-Logs/a.jpg`],
      ['a transformation segment', `${base}/c_crop,w_10/members/m1/food-logs/a.jpg`],
      ['the folder itself', `${base}/members/m1/food-logs.jpg`],
      ['the metadata IP as host', 'https://169.254.169.254/fitops/image/upload/members/m1/food-logs/a.jpg'],
      ['localhost', 'http://localhost:9001/api/v1/health'],
      ['https localhost', 'https://localhost/fitops/image/upload/members/m1/food-logs/a.jpg'],
      ['a non-default port', 'https://res.cloudinary.com:8443/fitops/image/upload/members/m1/food-logs/a.jpg'],
      ['userinfo', 'https://u:p@res.cloudinary.com/fitops/image/upload/members/m1/food-logs/a.jpg'],
      ['a username only', 'https://u@res.cloudinary.com/fitops/image/upload/members/m1/food-logs/a.jpg'],
      ['a literal .. path', `${base}/members/m1/food-logs/../../m2/x.jpg`],
      ['not a URL', 'not a url'],
    ])('rejects %s', (_label, url) => {
      expect(adapter.ownImageUrl(url, folders)).toBeNull();
    });
  });

  describe('deleteImagesByPrefix', () => {
    it('deletes until Cloudinary reports nothing left', async () => {
      const spy = jest
        .spyOn(cloudinary.api, 'delete_resources_by_prefix')
        .mockResolvedValueOnce({ deleted: { a: 'deleted', b: 'not_found' }, partial: true })
        .mockResolvedValueOnce({ deleted: { c: 'deleted' }, partial: false });

      await expect(adapter.deleteImagesByPrefix('members/m1/')).resolves.toBe(2);
      expect(spy).toHaveBeenCalledTimes(2);
      expect(spy).toHaveBeenCalledWith('members/m1/');
    });

    it.each(['', 'members/', 'members', 'members/m1', 'members/../', 'members/m1/%'])('refuses the prefix "%s"', async (prefix) => {
      const spy = jest.spyOn(cloudinary.api, 'delete_resources_by_prefix');
      await expect(adapter.deleteImagesByPrefix(prefix)).rejects.toThrow('Refusing to delete by prefix');
      expect(spy).not.toHaveBeenCalled();
    });
  });
});
