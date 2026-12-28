import { createHash } from 'node:crypto';
import {
  ACCOUNT_ATTEMPTS_PER_MINUTE,
  ACCOUNT_FAILURE_LIMIT,
  ADMIN_ACCOUNT_FAILURE_LIMIT,
  LoginLockoutService,
  LOGIN_FAILURE_LIMIT,
  LOGIN_LOCKED,
  LOGIN_RATE_LIMITED,
} from './login-lockout.service';
import { InvalidCredentialsError } from '../../domain/errors/invalid-credentials.error';
import { InvalidMfaCodeError } from '../../domain/errors/invalid-mfa-code.error';
import { TooManyRequestsError } from '../../../../common/errors';
import { LoginType } from '../../../../common/enums';
import type { RateLimiterService } from '../../../../common/rate-limiter/rate-limiter.service';

const mockRateLimiter = {
  hit: jest.fn(),
  increment: jest.fn(),
  undo: jest.fn().mockResolvedValue(undefined),
  block: jest.fn().mockResolvedValue(undefined),
  isBlocked: jest.fn(),
  reset: jest.fn().mockResolvedValue(undefined),
};

const IP = '203.0.113.7';
const hashOf = (email: string) => createHash('sha256').update(email).digest('hex');
const keysFor = (type: string, email: string, ip = IP) => {
  const account = `login-lockout:${type}:${hashOf(email)}`;
  return {
    attempts: `login-rate:${type}:${hashOf(email)}`,
    ipFailures: `${account}:ip:${ip}:failures`,
    ipLock: `${account}:ip:${ip}:locked`,
    accountFailures: `${account}:failures`,
    accountLock: `${account}:locked`,
  };
};

/** Counters returned by increment: [per IP, per account]. */
const counts = (ip: number, account: number) =>
  mockRateLimiter.increment.mockImplementation(async (key: string) => (key.includes(':ip:') ? ip : account));

describe('LoginLockoutService', () => {
  let service: LoginLockoutService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockRateLimiter.isBlocked.mockResolvedValue(false);
    mockRateLimiter.hit.mockResolvedValue(true);
    counts(1, 1);
    service = new LoginLockoutService(mockRateLimiter as unknown as RateLimiterService);
  });

  it('counts the attempt before it runs, and on success clears the IP count and gives back the account one', async () => {
    const keys = keysFor('gym', 'member@gym.com');
    const attempt = jest.fn(async () => {
      expect(mockRateLimiter.increment).toHaveBeenCalledWith(keys.ipFailures, 900);
      expect(mockRateLimiter.increment).toHaveBeenCalledWith(keys.accountFailures, 900);
      return 'tokens';
    });

    await expect(service.run(LoginType.GYM, 'member@gym.com', IP, attempt)).resolves.toBe('tokens');
    expect(mockRateLimiter.reset).toHaveBeenCalledWith(keys.ipFailures);
    expect(mockRateLimiter.undo).toHaveBeenCalledWith(keys.accountFailures);
    expect(mockRateLimiter.undo).not.toHaveBeenCalledWith(keys.ipFailures);
  });

  it('only gives back the reservation after a success when clearOnSuccess is false (admin password step)', async () => {
    const keys = keysFor('admin', 'admin@x.com');
    await service.run(LoginType.ADMIN, 'admin@x.com', IP, async () => 'mfa-step', { clearOnSuccess: false });
    expect(mockRateLimiter.reset).not.toHaveBeenCalled();
    expect(mockRateLimiter.undo).toHaveBeenCalledWith(keys.ipFailures);
    expect(mockRateLimiter.undo).toHaveBeenCalledWith(keys.accountFailures);
  });

  it('keeps the count for a wrong authenticator code', async () => {
    const attempt = jest.fn().mockRejectedValue(new InvalidMfaCodeError());

    await expect(service.run(LoginType.ADMIN, 'admin@x.com', IP, attempt)).rejects.toThrow(InvalidMfaCodeError);
    expect(mockRateLimiter.undo).not.toHaveBeenCalled();
    expect(mockRateLimiter.block).not.toHaveBeenCalled();
  });

  it('keeps the count for a wrong password and rethrows the same error', async () => {
    const attempt = jest.fn().mockRejectedValue(new InvalidCredentialsError());

    await expect(service.run(LoginType.ORG, 'owner@org.com', IP, attempt)).rejects.toThrow(InvalidCredentialsError);
    expect(mockRateLimiter.undo).not.toHaveBeenCalled();
    expect(mockRateLimiter.block).not.toHaveBeenCalled();
  });

  it('keys on a hash of the trimmed, lower-cased email, never the email itself', async () => {
    await service.run(LoginType.ADMIN, '  Admin@Example.COM ', IP, async () => 'ok');
    const usedKeys: string[] = mockRateLimiter.increment.mock.calls.map((c: unknown[]) => c[0] as string);
    expect(usedKeys).toContain(keysFor('admin', 'admin@example.com').accountFailures);
    expect(usedKeys.join(' ').toLowerCase()).not.toContain('example.com');
  });

  it(`locks the account for that IP for 15 minutes on the ${LOGIN_FAILURE_LIMIT}th failure`, async () => {
    counts(LOGIN_FAILURE_LIMIT, LOGIN_FAILURE_LIMIT);
    const attempt = jest.fn().mockRejectedValue(new InvalidCredentialsError());
    const keys = keysFor('gym', 'member@gym.com');

    // The failure that reaches the limit still answers like a wrong password.
    await expect(service.run(LoginType.GYM, 'member@gym.com', IP, attempt)).rejects.toThrow(InvalidCredentialsError);
    expect(mockRateLimiter.block).toHaveBeenCalledWith(keys.ipLock, 900);
    expect(mockRateLimiter.reset).toHaveBeenCalledWith(keys.ipFailures);
    expect(mockRateLimiter.block).not.toHaveBeenCalledWith(keys.accountLock, expect.anything());
  });

  it(`locks the account for every IP after ${ACCOUNT_FAILURE_LIMIT} failures from all IPs`, async () => {
    counts(1, ACCOUNT_FAILURE_LIMIT);
    const attempt = jest.fn().mockRejectedValue(new InvalidCredentialsError());
    const keys = keysFor('gym', 'member@gym.com');

    await expect(service.run(LoginType.GYM, 'member@gym.com', IP, attempt)).rejects.toThrow(InvalidCredentialsError);
    expect(mockRateLimiter.block).toHaveBeenCalledWith(keys.accountLock, 900);
    expect(mockRateLimiter.block).not.toHaveBeenCalledWith(keys.ipLock, expect.anything());
  });

  it(`locks a system admin account for every IP after ${ADMIN_ACCOUNT_FAILURE_LIMIT} failures`, async () => {
    counts(1, ADMIN_ACCOUNT_FAILURE_LIMIT);
    const attempt = jest.fn().mockRejectedValue(new InvalidMfaCodeError());

    await expect(service.run(LoginType.ADMIN, 'admin@x.com', IP, attempt)).rejects.toThrow(InvalidMfaCodeError);
    expect(mockRateLimiter.block).toHaveBeenCalledWith(keysFor('admin', 'admin@x.com').accountLock, 900);
  });

  it('refuses an attempt over the limit without running it (parallel burst) and gives the reservation back', async () => {
    counts(LOGIN_FAILURE_LIMIT + 1, 5);
    const attempt = jest.fn().mockResolvedValue('tokens');
    const keys = keysFor('gym', 'member@gym.com');

    await expect(service.run(LoginType.GYM, 'member@gym.com', IP, attempt)).rejects.toMatchObject({ code: LOGIN_LOCKED });
    expect(attempt).not.toHaveBeenCalled();
    expect(mockRateLimiter.undo).toHaveBeenCalledWith(keys.ipFailures);
    expect(mockRateLimiter.undo).toHaveBeenCalledWith(keys.accountFailures);
  });

  it('rejects with 429 while locked for this IP, without checking the password', async () => {
    const keys = keysFor('gym', 'member@gym.com');
    mockRateLimiter.isBlocked.mockImplementation(async (key: string) => key === keys.ipLock);
    const attempt = jest.fn().mockResolvedValue('tokens');

    const error = await service.run(LoginType.GYM, 'member@gym.com', IP, attempt).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TooManyRequestsError);
    expect((error as TooManyRequestsError).statusCode).toBe(429);
    expect((error as TooManyRequestsError).message).toBe('Too many attempts, try again later.');
    expect(attempt).not.toHaveBeenCalled();
  });

  it('lets the same account sign in from another IP while one IP is locked', async () => {
    const locked = keysFor('gym', 'member@gym.com');
    mockRateLimiter.isBlocked.mockImplementation(async (key: string) => key === locked.ipLock);

    await expect(service.run(LoginType.GYM, 'member@gym.com', '198.51.100.1', async () => 'ok')).resolves.toBe('ok');
  });

  it('keeps an IPv6 client locked across addresses in the same /64', async () => {
    const locked = keysFor('gym', 'member@gym.com', '2001:db8:abcd:12::/64');
    mockRateLimiter.isBlocked.mockImplementation(async (key: string) => key === locked.ipLock);

    const attempt = jest.fn(async () => 'ok');
    await expect(service.run(LoginType.GYM, 'member@gym.com', '2001:db8:abcd:12:9999::7', attempt)).rejects.toMatchObject({
      code: LOGIN_LOCKED,
    });
    expect(attempt).not.toHaveBeenCalled();
  });

  it('rejects with 429 while the account is locked for every IP', async () => {
    const keys = keysFor('gym', 'member@gym.com');
    mockRateLimiter.isBlocked.mockImplementation(async (key: string) => key === keys.accountLock);

    await expect(service.run(LoginType.GYM, 'member@gym.com', '198.51.100.1', async () => 'ok')).rejects.toThrow(
      TooManyRequestsError,
    );
  });

  it(`allows at most ${ACCOUNT_ATTEMPTS_PER_MINUTE} attempts per account per minute`, async () => {
    mockRateLimiter.hit.mockResolvedValue(false);
    const attempt = jest.fn().mockResolvedValue('ok');

    await expect(service.run(LoginType.GYM, 'member@gym.com', IP, attempt)).rejects.toMatchObject({ code: LOGIN_RATE_LIMITED });
    expect(mockRateLimiter.hit).toHaveBeenCalledWith(keysFor('gym', 'member@gym.com').attempts, ACCOUNT_ATTEMPTS_PER_MINUTE, 60);
    expect(attempt).not.toHaveBeenCalled();
    expect(mockRateLimiter.increment).not.toHaveBeenCalled();
  });

  it('keeps separate counters per login type', async () => {
    mockRateLimiter.isBlocked.mockImplementation(async (key: string) => key.startsWith('login-lockout:org:'));

    await expect(service.run(LoginType.ORG, 'a@b.com', IP, async () => 'ok')).rejects.toMatchObject({ code: LOGIN_LOCKED });
    await expect(service.run(LoginType.GYM, 'a@b.com', IP, async () => 'ok')).resolves.toBe('ok');
  });

  it('gives the reservation back for errors other than wrong credentials', async () => {
    const attempt = jest.fn().mockRejectedValue(new Error('database down'));
    const keys = keysFor('gym', 'member@gym.com');

    await expect(service.run(LoginType.GYM, 'member@gym.com', IP, attempt)).rejects.toThrow('database down');
    expect(mockRateLimiter.undo).toHaveBeenCalledWith(keys.ipFailures);
    expect(mockRateLimiter.undo).toHaveBeenCalledWith(keys.accountFailures);
    expect(mockRateLimiter.block).not.toHaveBeenCalled();
  });
});
