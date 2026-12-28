import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { LogoutDto } from './logout.dto';

const errors = (body: object) =>
  validateSync(plainToInstance(LogoutDto, body), { whitelist: true, forbidNonWhitelisted: true }).map((e) => e.property);

describe('LogoutDto', () => {
  it('takes a refresh token alone or with a push token', () => {
    expect(errors({ refreshToken: 'rt' })).toEqual([]);
    expect(errors({ refreshToken: 'rt', pushToken: 'ExponentPushToken[abc]' })).toEqual([]);
  });

  it.each([
    ['empty', ''],
    ['too long', 'p'.repeat(513)],
    ['not a string', 42],
  ])('refuses a push token that is %s', (_label, pushToken) => {
    expect(errors({ refreshToken: 'rt', pushToken })).toEqual(['pushToken']);
  });

  it('still needs the refresh token', () => {
    expect(errors({ pushToken: 'ExponentPushToken[abc]' })).toEqual(['refreshToken']);
  });
});
