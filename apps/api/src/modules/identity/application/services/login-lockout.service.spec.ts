import { createHash } from 'node:crypto';
import { LoginLockoutService, LOGIN_FAILURE_LIMIT } from './login-lockout.service';
import { InvalidCredentialsError } from '../../domain/errors/invalid-credentials.error';
import { InvalidMfaCodeError } from '../../domain/errors/invalid-mfa-code.error';
import { TooManyRequestsError } from '../../../../common/errors';
import { LoginType } from '../../../../common/enums';
import type { RateLimiterService } from '../../../../common/rate-limiter/rate-limiter.service';

const mockRateLimiter = {
  hit: jest.fn(),
  increment: jest.fn(),
  block: jest.fn().mockResolvedValue(undefined),
  isBlocked: jest.fn(),
  reset: jest.fn().mockResolvedValue(undefined),
};

const hashOf = (email: string) => createHash('sha256').update(email).digest('hex');

describe('LoginLockoutService', () => {
  let service: LoginLockoutService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockRateLimiter.isBlocked.mockResolvedValue(false);
    mockRateLimiter.increment.mockResolvedValue(1);
    service = new LoginLockoutService(mockRateLimiter as unknown as RateLimiterService);
  });

  it('returns the result and clears the failure count on a successful sign-in', async () => {
    const result = await service.run(LoginType.GYM, 'member@gym.com', async () => 'tokens');

    expect(result).toBe('tokens');
    expect(mockRateLimiter.reset).toHaveBeenCalledWith(`login-lockout:gym:${hashOf('member@gym.com')}:failures`);
    expect(mockRateLimiter.increment).not.toHaveBeenCalled();
  });

  it('keeps the failure count after a success when clearOnSuccess is false (admin password step)', async () => {
    await service.run(LoginType.ADMIN, 'admin@x.com', async () => 'mfa-step', { clearOnSuccess: false });
    expect(mockRateLimiter.reset).not.toHaveBeenCalled();
  });

  it('counts a wrong authenticator code as a failed sign-in', async () => {
    const attempt = jest.fn().mockRejectedValue(new InvalidMfaCodeError());

    await expect(service.run(LoginType.ADMIN, 'admin@x.com', attempt)).rejects.toThrow(InvalidMfaCodeError);
    expect(mockRateLimiter.increment).toHaveBeenCalledWith(`login-lockout:admin:${hashOf('admin@x.com')}:failures`, 900);
  });

  it('counts a failed sign-in and rethrows the same error', async () => {
    const attempt = jest.fn().mockRejectedValue(new InvalidCredentialsError());

    await expect(service.run(LoginType.ORG, 'owner@org.com', attempt)).rejects.toThrow(InvalidCredentialsError);
    expect(mockRateLimiter.increment).toHaveBeenCalledWith(`login-lockout:org:${hashOf('owner@org.com')}:failures`, 900);
    expect(mockRateLimiter.block).not.toHaveBeenCalled();
  });

  it('keys on a hash of the trimmed, lower-cased email, never the email itself', async () => {
    const attempt = jest.fn().mockRejectedValue(new InvalidCredentialsError());

    await expect(service.run(LoginType.ADMIN, '  Admin@Example.COM ', attempt)).rejects.toThrow();
    const key: string = mockRateLimiter.increment.mock.calls[0][0];
    expect(key).toBe(`login-lockout:admin:${hashOf('admin@example.com')}:failures`);
    expect(key.toLowerCase()).not.toContain('example.com');
  });

  it(`locks the account for 15 minutes on the ${LOGIN_FAILURE_LIMIT}th failure`, async () => {
    mockRateLimiter.increment.mockResolvedValue(LOGIN_FAILURE_LIMIT);
    const attempt = jest.fn().mockRejectedValue(new InvalidCredentialsError());

    // The failure that reaches the limit still answers like a wrong password.
    await expect(service.run(LoginType.GYM, 'member@gym.com', attempt)).rejects.toThrow(InvalidCredentialsError);
    const id = hashOf('member@gym.com');
    expect(mockRateLimiter.block).toHaveBeenCalledWith(`login-lockout:gym:${id}:locked`, 900);
    expect(mockRateLimiter.reset).toHaveBeenCalledWith(`login-lockout:gym:${id}:failures`);
  });

  it('rejects with 429 while locked, without checking the password', async () => {
    mockRateLimiter.isBlocked.mockResolvedValue(true);
    const attempt = jest.fn().mockResolvedValue('tokens');

    const error = await service.run(LoginType.GYM, 'member@gym.com', attempt).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TooManyRequestsError);
    expect((error as TooManyRequestsError).statusCode).toBe(429);
    expect((error as TooManyRequestsError).message).toBe('Too many attempts, try again later.');
    expect(attempt).not.toHaveBeenCalled();
  });

  it('keeps separate counters per login type', async () => {
    mockRateLimiter.isBlocked.mockImplementation(async (key: string) => key.startsWith('login-lockout:org:'));

    await expect(service.run(LoginType.ORG, 'a@b.com', async () => 'ok')).rejects.toThrow(TooManyRequestsError);
    await expect(service.run(LoginType.GYM, 'a@b.com', async () => 'ok')).resolves.toBe('ok');
  });

  it('does not count errors other than wrong credentials', async () => {
    const attempt = jest.fn().mockRejectedValue(new Error('database down'));

    await expect(service.run(LoginType.GYM, 'member@gym.com', attempt)).rejects.toThrow('database down');
    expect(mockRateLimiter.increment).not.toHaveBeenCalled();
  });
});
