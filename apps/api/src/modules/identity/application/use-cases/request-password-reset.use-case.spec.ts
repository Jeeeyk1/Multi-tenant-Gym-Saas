import { RequestPasswordResetUseCase } from './request-password-reset.use-case';
import type { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import type { EmailService } from '../../../../common/email/email.service';

const repo = {
  findUserByEmail: jest.fn(),
  createPasswordResetToken: jest.fn(),
} as unknown as jest.Mocked<IdentityRepository>;
const email = { sendPasswordReset: jest.fn() } as unknown as jest.Mocked<EmailService>;

const user = { id: 'user-1', email: 'ana@gym.test', fullName: 'Ana', emailVerifiedAt: new Date('2026-01-01') };

/** Lets the background work started by execute() finish. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

describe('RequestPasswordResetUseCase', () => {
  const useCase = new RequestPasswordResetUseCase(repo, email);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.createPasswordResetToken.mockResolvedValue('raw-reset-token');
    email.sendPasswordReset.mockResolvedValue(true as never);
  });

  it('emails a reset link to an activated account and returns nothing', async () => {
    repo.findUserByEmail.mockResolvedValue(user as never);

    expect(useCase.execute('ana@gym.test')).toBeUndefined();
    await settle();
    expect(repo.createPasswordResetToken).toHaveBeenCalledWith('user-1');
    expect(email.sendPasswordReset).toHaveBeenCalledWith({ to: 'ana@gym.test', fullName: 'Ana', token: 'raw-reset-token' });
  });

  it('answers the same way for an unknown email, without creating a token or sending anything', async () => {
    repo.findUserByEmail.mockResolvedValue(null);

    expect(useCase.execute('nobody@gym.test')).toBeUndefined();
    await settle();
    expect(repo.createPasswordResetToken).not.toHaveBeenCalled();
    expect(email.sendPasswordReset).not.toHaveBeenCalled();
  });

  it('does not send a reset to an account that was never activated (the invite link is the way in)', async () => {
    repo.findUserByEmail.mockResolvedValue({ ...user, emailVerifiedAt: null } as never);

    useCase.execute('ana@gym.test');
    await settle();
    expect(repo.createPasswordResetToken).not.toHaveBeenCalled();
    expect(email.sendPasswordReset).not.toHaveBeenCalled();
  });

  it('returns before the lookup, token and email finish', () => {
    repo.findUserByEmail.mockReturnValue(new Promise(() => undefined) as never);

    expect(useCase.execute('ana@gym.test')).toBeUndefined();
    expect(email.sendPasswordReset).not.toHaveBeenCalled();
  });

  it('logs a failure instead of throwing it to the caller', async () => {
    repo.findUserByEmail.mockResolvedValue(user as never);
    email.sendPasswordReset.mockRejectedValue(new Error('provider down') as never);

    expect(() => useCase.execute('ana@gym.test')).not.toThrow();
    await settle();
  });
});
