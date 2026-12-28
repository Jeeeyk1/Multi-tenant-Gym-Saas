import { Logger } from '@nestjs/common';
import { RemoveMemberUseCase } from './remove-member.use-case';
import { SessionEndReason } from '../../../../common/enums';
import type { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { SessionRevocationService } from '../../../identity/application/services/session-revocation.service';
import type { StoragePort } from '../../../../common/adapters/storage/storage.port';
import type { CacheService } from '../../../../common/cache/cache.service';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const mockRepo = { findMemberForRemoval: jest.fn(), anonymiseMember: jest.fn() };
const mockSessions = { endGymSessions: jest.fn() };
const storage = {
  uploadImage: jest.fn(),
  deleteImage: jest.fn(),
  deleteImageByUrl: jest.fn(),
  deleteImagesByPrefix: jest.fn(),
  ownImageUrl: jest.fn(),
};
const cache = { del: jest.fn() };

const owner: AuthenticatedUser = { type: 'gym', sub: 'owner-1', gymId: 'gym-1', roles: ['OWNER'], permissions: ['members.delete'] };
const memberRow = (overrides: Record<string, unknown> = {}) => ({
  memberId: 'member-1',
  userId: 'user-1',
  status: 'ACTIVE',
  keepsLogin: false,
  isStaffHere: false,
  ...overrides,
});
const flushBackground = () => new Promise((resolve) => setImmediate(resolve));

describe('RemoveMemberUseCase', () => {
  const useCase = new RemoveMemberUseCase(
    mockRepo as unknown as MembersRepository,
    mockSessions as unknown as SessionRevocationService,
    storage as unknown as StoragePort,
    cache as unknown as CacheService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    mockRepo.findMemberForRemoval.mockResolvedValue(memberRow());
    mockRepo.anonymiseMember.mockResolvedValue({ photoUrls: [] });
    mockSessions.endGymSessions.mockResolvedValue(undefined);
    storage.deleteImageByUrl.mockResolvedValue(true);
    storage.deleteImagesByPrefix.mockResolvedValue(0);
    cache.del.mockResolvedValue(undefined);
  });

  it('anonymises the member and their login when nothing else uses it, and ends their sessions here', async () => {
    await expect(useCase.execute('gym-1', 'member-1', owner)).resolves.toEqual({ userDeleted: true });
    expect(mockRepo.findMemberForRemoval).toHaveBeenCalledWith('member-1', 'gym-1');
    expect(mockRepo.anonymiseMember).toHaveBeenCalledWith('member-1', 'user-1', {
      gymId: 'gym-1',
      anonymiseLogin: true,
      isStaffHere: false,
    });
    expect(mockSessions.endGymSessions).toHaveBeenCalledWith('user-1', 'gym-1', SessionEndReason.MEMBER_REMOVED);
    expect(cache.del).toHaveBeenCalled();
  });

  it('keeps a login that is also used elsewhere, and still ends the sessions here', async () => {
    mockRepo.findMemberForRemoval.mockResolvedValue(memberRow({ keepsLogin: true, isStaffHere: true }));
    await expect(useCase.execute('gym-1', 'member-1', owner)).resolves.toEqual({ userDeleted: false });
    expect(mockRepo.anonymiseMember).toHaveBeenCalledWith('member-1', 'user-1', {
      gymId: 'gym-1',
      anonymiseLogin: false,
      isStaffHere: true,
    });
    expect(mockSessions.endGymSessions).toHaveBeenCalledWith('user-1', 'gym-1', SessionEndReason.MEMBER_REMOVED);
  });

  it("deletes the member's photos after responding, inside their own folders", async () => {
    mockRepo.anonymiseMember.mockResolvedValue({ photoUrls: ['https://res.cloudinary.com/x/image/upload/a.jpg'] });
    await useCase.execute('gym-1', 'member-1', owner);
    await flushBackground();
    expect(storage.deleteImageByUrl).toHaveBeenCalledWith('https://res.cloudinary.com/x/image/upload/a.jpg', [
      'members/member-1',
      'gyms/gym-1/leaderboard',
    ]);
    expect(storage.deleteImagesByPrefix).toHaveBeenCalledWith('members/member-1/');
  });

  it('still answers when storage fails', async () => {
    storage.deleteImagesByPrefix.mockRejectedValue(new Error('storage down'));
    await expect(useCase.execute('gym-1', 'member-1', owner)).resolves.toEqual({ userDeleted: true });
    await flushBackground();
    expect(Logger.prototype.error).toHaveBeenCalled();
  });

  it('returns 404 for a member of another gym, without changing anything', async () => {
    mockRepo.findMemberForRemoval.mockResolvedValue(null);
    await expect(useCase.execute('gym-1', 'member-x', owner)).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
    expect(mockRepo.anonymiseMember).not.toHaveBeenCalled();
    expect(mockSessions.endGymSessions).not.toHaveBeenCalled();
  });

  it('answers 409 for a member who already deleted their account', async () => {
    mockRepo.findMemberForRemoval.mockResolvedValue(memberRow({ status: 'DELETED' }));
    await expect(useCase.execute('gym-1', 'member-1', owner)).rejects.toMatchObject({ code: 'MEMBER_DELETED' });
    expect(mockRepo.anonymiseMember).not.toHaveBeenCalled();
  });

  it('answers 409 when another request removed the member first', async () => {
    mockRepo.anonymiseMember.mockResolvedValue(null);
    await expect(useCase.execute('gym-1', 'member-1', owner)).rejects.toMatchObject({ code: 'MEMBER_DELETED' });
    expect(mockSessions.endGymSessions).not.toHaveBeenCalled();
  });

  it('needs members.delete', async () => {
    await expect(useCase.execute('gym-1', 'member-1', { ...owner, permissions: [] })).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
  });
});
