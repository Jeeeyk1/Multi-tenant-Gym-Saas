import { GetMemberQrUseCase } from './get-member-qr.use-case';
import { Permission } from '../../../../common/enums';
import type { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = { findMemberById: jest.fn() } as unknown as jest.Mocked<MembersRepository>;
const gymUser = (sub: string, permissions: string[] = []): AuthenticatedUser => ({
  sub,
  type: 'gym',
  gymId: 'gym-1',
  roles: [],
  permissions,
});

describe('GetMemberQrUseCase', () => {
  const useCase = new GetMemberQrUseCase(repo);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.findMemberById.mockResolvedValue({ id: 'member-1', user: { id: 'user-member' }, qrCodeToken: 'qr-abc' } as never);
  });

  it('gives a member their own QR token, and only the token', async () => {
    await expect(useCase.execute('gym-1', 'member-1', gymUser('user-member'))).resolves.toEqual({ qrCodeToken: 'qr-abc' });
    expect(repo.findMemberById).toHaveBeenCalledWith('member-1', 'gym-1');
  });

  it('gives staff with members.details any member in the gym', async () => {
    await expect(
      useCase.execute('gym-1', 'member-1', gymUser('user-staff', [Permission.MEMBERS_DETAILS])),
    ).resolves.toEqual({ qrCodeToken: 'qr-abc' });
  });

  it("refuses another member's QR, and staff with only members.view", async () => {
    await expect(useCase.execute('gym-1', 'member-1', gymUser('user-other'))).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    await expect(
      useCase.execute('gym-1', 'member-1', gymUser('user-trainer', [Permission.MEMBERS_VIEW])),
    ).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
  });

  it('answers not found for a member of another gym', async () => {
    repo.findMemberById.mockResolvedValue(null);
    await expect(useCase.execute('gym-1', 'member-x', gymUser('user-member'))).rejects.toMatchObject({
      code: 'MEMBER_NOT_FOUND',
    });
  });

  it('refuses a token for another gym before any lookup', async () => {
    await expect(useCase.execute('gym-2', 'member-1', gymUser('user-member'))).rejects.toMatchObject({
      code: 'GYM_ACCESS_DENIED',
    });
    expect(repo.findMemberById).not.toHaveBeenCalled();
  });
});
