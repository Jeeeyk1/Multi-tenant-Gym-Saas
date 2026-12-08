import { RemoveMemberUseCase } from './remove-member.use-case';
import { SessionEndReason } from '../../../../common/enums';
import type { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { SessionRevocationService } from '../../../identity/application/services/session-revocation.service';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const mockRepo = { findMemberById: jest.fn(), removeMember: jest.fn() };
const mockSessions = { endGymSessions: jest.fn().mockResolvedValue(undefined) };

const owner: AuthenticatedUser = { type: 'gym', sub: 'owner-1', gymId: 'gym-1', roles: ['OWNER'], permissions: ['members.delete'] };

describe('RemoveMemberUseCase', () => {
  const useCase = new RemoveMemberUseCase(
    mockRepo as unknown as MembersRepository,
    mockSessions as unknown as SessionRevocationService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    mockRepo.findMemberById.mockResolvedValue({ id: 'member-1', user: { id: 'user-1' } });
    mockRepo.removeMember.mockResolvedValue({ userDeleted: false });
  });

  it("removes the member and ends their sessions at this gym", async () => {
    await expect(useCase.execute('gym-1', 'member-1', owner)).resolves.toEqual({ userDeleted: false });
    expect(mockRepo.removeMember).toHaveBeenCalledWith('member-1', 'gym-1');
    expect(mockSessions.endGymSessions).toHaveBeenCalledWith('user-1', 'gym-1', SessionEndReason.MEMBER_REMOVED);
  });

  it('returns 404 for a member of another gym, without ending anything', async () => {
    mockRepo.findMemberById.mockResolvedValue(null);
    await expect(useCase.execute('gym-1', 'member-x', owner)).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
    expect(mockSessions.endGymSessions).not.toHaveBeenCalled();
  });

  it('needs members.delete', async () => {
    await expect(useCase.execute('gym-1', 'member-1', { ...owner, permissions: [] })).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
  });
});
