import { Logger } from '@nestjs/common';
import { RefreshTokenUseCase, REFRESH_REUSE_GRACE_MS } from './refresh-token.use-case';
import { TokenInvalidError } from '../../domain/errors/token-invalid.error';
import { TokenSupersededError } from '../../domain/errors/token-superseded.error';
import type { AccessTokenService } from '../../../../common/auth/access-token.service';
import type { ConfigService } from '@nestjs/config';
import type { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import type { SessionRevocationService } from '../services/session-revocation.service';

const mockRepo = {
  hashToken: jest.fn().mockReturnValue('hashed'),
  findRefreshToken: jest.fn(),
  isUserActive: jest.fn(),
  findOrgMember: jest.fn(),
  findGymStaffWithPermissions: jest.fn(),
  findGymMember: jest.fn(),
  findGymRoleOverrides: jest.fn(),
  findActiveGymCode: jest.fn(),
  isOrganizationActive: jest.fn(),
  revokeRefreshTokenById: jest.fn(),
  revokeAllRefreshTokens: jest.fn(),
  rotateRefreshToken: jest.fn(),
  generateRefreshTokenPair: jest.fn(),
};

const mockJwt = { signUser: jest.fn() };
const mockSessions = { disconnectChatEverywhere: jest.fn() };
const DAY = 86_400_000;
const mockConfig = { getOrThrow: jest.fn().mockReturnValue('7d') } as unknown as ConfigService;

const FUTURE = new Date(Date.now() + 86_400_000);
const stored = (over: Record<string, unknown> = {}) => ({
  id: 'rt-1',
  userId: 'user-1',
  deviceInfo: { type: 'gym', gymId: 'gym-1' },
  isRevoked: false,
  replacedAt: null,
  expiresAt: FUTURE,
  ...over,
});
const staffRecord = {
  id: 'staff-1',
  roles: [{ role: { name: 'STAFF', rolePermissions: [{ permission: { key: 'members.view' } }] } }],
};

describe('RefreshTokenUseCase', () => {
  let useCase: RefreshTokenUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    mockRepo.isUserActive.mockResolvedValue(true);
    mockRepo.findGymStaffWithPermissions.mockResolvedValue(null);
    mockRepo.findGymMember.mockResolvedValue(null);
    mockRepo.findGymRoleOverrides.mockResolvedValue([]);
    mockRepo.findActiveGymCode.mockResolvedValue('FITMNL');
    mockRepo.isOrganizationActive.mockResolvedValue(true);
    mockRepo.rotateRefreshToken.mockResolvedValue(true);
    mockRepo.revokeAllRefreshTokens.mockResolvedValue(3);
    mockRepo.generateRefreshTokenPair.mockReturnValue({ raw: 'new-raw', hash: 'new-hash' });
    mockJwt.signUser.mockReturnValue('new-access');
    useCase = new RefreshTokenUseCase(
      mockRepo as unknown as IdentityRepository,
      mockJwt as unknown as AccessTokenService,
      mockConfig,
      mockSessions as unknown as SessionRevocationService,
    );
  });

  describe('rotation', () => {
    it('rotates an org token atomically and returns the new pair', async () => {
      mockRepo.findRefreshToken.mockResolvedValue(stored({ deviceInfo: { type: 'org', organizationId: 'org-1' } }));
      mockRepo.findOrgMember.mockResolvedValue({ role: 'OWNER' });

      await expect(useCase.execute('raw')).resolves.toEqual({ accessToken: 'new-access', refreshToken: 'new-raw' });
      expect(mockRepo.rotateRefreshToken).toHaveBeenCalledWith('rt-1', {
        userId: 'user-1',
        tokenHash: 'new-hash',
        expiresAt: expect.any(Date),
        context: { type: 'org', organizationId: 'org-1', sessionStartedAt: expect.any(String) },
      });
      expect(mockJwt.signUser).toHaveBeenCalledWith({ sub: 'user-1', type: 'org', organizationId: 'org-1', orgRole: 'OWNER' });
    });

    it('rotates a staff token with current permissions', async () => {
      mockRepo.findRefreshToken.mockResolvedValue(stored());
      mockRepo.findGymStaffWithPermissions.mockResolvedValue(staffRecord);

      await useCase.execute('raw');

      expect(mockJwt.signUser).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'gym', gymId: 'gym-1', gymCode: 'FITMNL', roles: ['STAFF'], permissions: ['members.view'] }),
      );
    });

    it('refuses when the same token was rotated by a concurrent request (lost the conditional update)', async () => {
      mockRepo.findRefreshToken.mockResolvedValue(stored());
      mockRepo.findGymMember.mockResolvedValue({ id: 'm-1', status: 'ACTIVE' });
      mockRepo.rotateRefreshToken.mockResolvedValue(false);

      await expect(useCase.execute('raw')).rejects.toThrow(TokenSupersededError);
      expect(mockJwt.signUser).not.toHaveBeenCalled();
      expect(mockRepo.revokeAllRefreshTokens).not.toHaveBeenCalled();
    });

    it('refuses an unknown or expired token', async () => {
      mockRepo.findRefreshToken.mockResolvedValue(null);
      await expect(useCase.execute('raw')).rejects.toThrow(TokenInvalidError);
      mockRepo.findRefreshToken.mockResolvedValue(stored({ expiresAt: new Date(Date.now() - 1000) }));
      await expect(useCase.execute('raw')).rejects.toThrow(TokenInvalidError);
      expect(mockRepo.rotateRefreshToken).not.toHaveBeenCalled();
    });
  });

  describe('reuse detection', () => {
    it("revokes all the user's refresh tokens when a rotated token comes back after the grace window", async () => {
      mockRepo.findRefreshToken.mockResolvedValue(
        stored({ isRevoked: true, replacedAt: new Date(Date.now() - REFRESH_REUSE_GRACE_MS - 1000) }),
      );

      await expect(useCase.execute('raw')).rejects.toThrow(TokenInvalidError);
      expect(mockRepo.revokeAllRefreshTokens).toHaveBeenCalledWith('user-1');
      expect(mockSessions.disconnectChatEverywhere).toHaveBeenCalledWith('user-1', 'SESSIONS_REVOKED');
      expect(Logger.prototype.warn).toHaveBeenCalledWith(expect.stringContaining('user=user-1'));
      expect(mockRepo.rotateRefreshToken).not.toHaveBeenCalled();
    });

    it('refuses without revoking the others inside the grace window (same client refreshing twice)', async () => {
      mockRepo.findRefreshToken.mockResolvedValue(stored({ isRevoked: true, replacedAt: new Date(Date.now() - 1000) }));

      await expect(useCase.execute('raw')).rejects.toThrow(TokenSupersededError);
      expect(mockRepo.revokeAllRefreshTokens).not.toHaveBeenCalled();
    });

    it('simply refuses a token revoked by sign-out or deactivation (never rotated)', async () => {
      mockRepo.findRefreshToken.mockResolvedValue(stored({ isRevoked: true, replacedAt: null }));

      await expect(useCase.execute('raw')).rejects.toThrow(TokenInvalidError);
      expect(mockRepo.revokeAllRefreshTokens).not.toHaveBeenCalled();
    });

    it('does not treat an expired rotated token as reuse', async () => {
      mockRepo.findRefreshToken.mockResolvedValue(
        stored({ isRevoked: true, replacedAt: new Date(Date.now() - 86_400_000), expiresAt: new Date(Date.now() - 1000) }),
      );
      await expect(useCase.execute('raw')).rejects.toThrow(TokenInvalidError);
      expect(mockRepo.revokeAllRefreshTokens).not.toHaveBeenCalled();
    });
  });

  describe('current state', () => {
    beforeEach(() => mockRepo.findRefreshToken.mockResolvedValue(stored()));

    const expectRefused = async () => {
      await expect(useCase.execute('raw')).rejects.toThrow(TokenInvalidError);
      expect(mockRepo.revokeRefreshTokenById).toHaveBeenCalledWith('rt-1');
      expect(mockRepo.rotateRefreshToken).not.toHaveBeenCalled();
      expect(mockJwt.signUser).not.toHaveBeenCalled();
    };

    it('refuses a deactivated user', async () => {
      mockRepo.isUserActive.mockResolvedValue(false);
      mockRepo.findGymStaffWithPermissions.mockResolvedValue(staffRecord);
      await expectRefused();
    });

    it('refuses deactivated staff who are not members (inactive staff rows are not returned)', async () => {
      await expectRefused();
    });

    it.each(['SUSPENDED', 'DELETED'])('refuses a %s member who is not staff', async (status) => {
      mockRepo.findGymMember.mockResolvedValue({ id: 'm-1', status });
      await expectRefused();
    });

    it('issues a member token for an active or expired membership', async () => {
      mockRepo.findGymMember.mockResolvedValue({ id: 'm-1', status: 'EXPIRED' });
      await useCase.execute('raw');
      expect(mockJwt.signUser).toHaveBeenCalledWith(
        expect.objectContaining({ roles: ['MEMBER'], permissions: ['checkins.self', 'announcements.view', 'leaderboard.submit.self'] }),
      );
    });

    it('gives active staff whose membership is suspended a staff token without the member role', async () => {
      mockRepo.findGymStaffWithPermissions.mockResolvedValue(staffRecord);
      mockRepo.findGymMember.mockResolvedValue({ id: 'm-1', status: 'SUSPENDED' });
      await useCase.execute('raw');
      expect(mockJwt.signUser).toHaveBeenCalledWith(expect.objectContaining({ roles: ['STAFF'] }));
    });

    it('refuses a gym that is no longer active (suspended)', async () => {
      mockRepo.findGymStaffWithPermissions.mockResolvedValue(staffRecord);
      mockRepo.findActiveGymCode.mockResolvedValue(null);
      await expectRefused();
    });

    it('refuses an organisation that is no longer active', async () => {
      mockRepo.findRefreshToken.mockResolvedValue(stored({ deviceInfo: { type: 'org', organizationId: 'org-1' } }));
      mockRepo.findOrgMember.mockResolvedValue({ role: 'OWNER' });
      mockRepo.isOrganizationActive.mockResolvedValue(false);
      await expectRefused();
    });

    it('refuses an org owner no longer in the organization', async () => {
      mockRepo.findRefreshToken.mockResolvedValue(stored({ deviceInfo: { type: 'org', organizationId: 'org-1' } }));
      mockRepo.findOrgMember.mockResolvedValue(null);
      await expectRefused();
    });
  });

  describe('absolute session lifetime', () => {
    beforeEach(() => mockRepo.findGymMember.mockResolvedValue({ id: 'm-1', status: 'ACTIVE' }));

    it('carries the sign-in time through rotation and never extends the token past 30 days from it', async () => {
      const startedAt = new Date(Date.now() - 27 * DAY).toISOString();
      mockRepo.findRefreshToken.mockResolvedValue(stored({ deviceInfo: { type: 'gym', gymId: 'gym-1', sessionStartedAt: startedAt } }));

      await useCase.execute('raw');
      const next = mockRepo.rotateRefreshToken.mock.calls[0][1];
      expect(next.context.sessionStartedAt).toBe(startedAt);
      expect(next.expiresAt.getTime()).toBe(new Date(startedAt).getTime() + 30 * DAY);
    });

    it('refuses and revokes a session older than 30 days', async () => {
      const startedAt = new Date(Date.now() - 31 * DAY).toISOString();
      mockRepo.findRefreshToken.mockResolvedValue(stored({ deviceInfo: { type: 'gym', gymId: 'gym-1', sessionStartedAt: startedAt } }));

      await expect(useCase.execute('raw')).rejects.toThrow(TokenInvalidError);
      expect(mockRepo.revokeRefreshTokenById).toHaveBeenCalledWith('rt-1');
      expect(mockRepo.rotateRefreshToken).not.toHaveBeenCalled();
    });

    it('starts the 30 days at the first refresh for a token issued before sessions had a start time', async () => {
      mockRepo.findRefreshToken.mockResolvedValue(stored());

      await useCase.execute('raw');
      const started = Date.parse(mockRepo.rotateRefreshToken.mock.calls[0][1].context.sessionStartedAt);
      expect(Math.abs(started - Date.now())).toBeLessThan(5_000);
    });
  });
});
