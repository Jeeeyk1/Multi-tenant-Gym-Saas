import { CheckInUseCase } from './check-in.use-case';
import type { CheckInsRepository } from '../../infrastructure/persistence/check-ins.repository';
import type { BadgesService } from '../../../badges/badges.service';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const mockRepo = {
  findGymForCheckin: jest.fn(),
  findMemberForCheckin: jest.fn(),
  findMemberByUserId: jest.fn(),
  findMemberByQrToken: jest.fn(),
  findActiveCheckin: jest.fn(),
  createCheckin: jest.fn(),
  closeCheckin: jest.fn(),
} as unknown as jest.Mocked<CheckInsRepository>;

const staffCaller: AuthenticatedUser = {
  type: 'gym',
  sub: 'staff-user-1',
  gymId: 'gym-1',
  roles: ['FRONT_DESK'],
  permissions: ['checkins.manage'],
};

const memberCaller: AuthenticatedUser = {
  type: 'gym',
  sub: 'member-user-1',
  gymId: 'gym-1',
  roles: ['MEMBER'],
  permissions: ['checkins.self', 'announcements.view'],
};

const gym = {
  id: 'gym-1',
  status: 'ACTIVE',
  timezone: 'Asia/Manila',
  is247: true, // use 24/7 to avoid timezone complexity in tests
  autoCheckoutHours: 5,
  checkinQrToken: 'gym-qr-token',
  schedules: [],
};

const activeMember = {
  id: 'member-1',
  gymId: 'gym-1',
  status: 'ACTIVE',
  expiryDate: new Date('2099-12-31'),
};

const newCheckin = { id: 'checkin-1', memberId: 'member-1', gymId: 'gym-1', method: 'MANUAL_STAFF' };

const mockBadges = { checkAuto: jest.fn().mockResolvedValue(undefined) } as unknown as jest.Mocked<BadgesService>;

describe('CheckInUseCase', () => {
  let useCase: CheckInUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new CheckInUseCase(mockRepo, mockBadges);
    mockRepo.findGymForCheckin.mockResolvedValue(gym as any);
    mockRepo.findMemberForCheckin.mockResolvedValue(activeMember as any);
    mockRepo.findMemberByUserId.mockResolvedValue(activeMember as any);
    mockRepo.findMemberByQrToken.mockResolvedValue(activeMember as any);
    mockRepo.findActiveCheckin.mockResolvedValue(null);
    mockRepo.createCheckin.mockResolvedValue(newCheckin as any);
  });

  it('creates a MANUAL_STAFF check-in with processedBy set', async () => {
    await useCase.execute('gym-1', { method: 'MANUAL_STAFF', memberId: 'member-1' }, staffCaller);
    expect(mockRepo.findMemberForCheckin).toHaveBeenCalledWith('member-1', 'gym-1');
    expect(mockRepo.createCheckin).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'MANUAL_STAFF', processedBy: 'staff-user-1' }),
    );
  });

  it('creates a QR_STAFF_SCAN check-in resolved by qrCodeToken', async () => {
    await useCase.execute('gym-1', { method: 'QR_STAFF_SCAN', qrCodeToken: 'tok-abc' }, staffCaller);
    expect(mockRepo.findMemberByQrToken).toHaveBeenCalledWith('tok-abc', 'gym-1');
    expect(mockRepo.createCheckin).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'QR_STAFF_SCAN', processedBy: 'staff-user-1' }),
    );
  });

  it('creates an APP_SELF_CHECKIN with null processedBy', async () => {
    await useCase.execute('gym-1', { method: 'APP_SELF_CHECKIN' }, memberCaller);
    expect(mockRepo.findMemberByUserId).toHaveBeenCalledWith('member-user-1', 'gym-1');
    expect(mockRepo.createCheckin).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'APP_SELF_CHECKIN', processedBy: null }),
    );
  });

  it('auto-closes a stale open check-in before creating a new one', async () => {
    const staleCheckin = { id: 'old-checkin', checkedInAt: new Date(Date.now() - 6 * 60 * 60 * 1000) };
    mockRepo.findActiveCheckin.mockResolvedValue(staleCheckin as any);

    await useCase.execute('gym-1', { method: 'MANUAL_STAFF', memberId: 'member-1' }, staffCaller);

    expect(mockRepo.closeCheckin).toHaveBeenCalledWith('old-checkin', true);
    expect(mockRepo.createCheckin).toHaveBeenCalled();
  });

  it('throws ConflictError when member has a fresh active check-in', async () => {
    const freshCheckin = { id: 'open-checkin', checkedInAt: new Date() };
    mockRepo.findActiveCheckin.mockResolvedValue(freshCheckin as any);

    await expect(
      useCase.execute('gym-1', { method: 'MANUAL_STAFF', memberId: 'member-1' }, staffCaller),
    ).rejects.toMatchObject({ code: 'ALREADY_CHECKED_IN' });
  });

  it('throws ConflictError when the database refuses a second active check-in (a race)', async () => {
    mockRepo.findActiveCheckin.mockResolvedValue(null);
    mockRepo.createCheckin.mockResolvedValue(null);

    await expect(
      useCase.execute('gym-1', { method: 'MANUAL_STAFF', memberId: 'member-1' }, staffCaller),
    ).rejects.toMatchObject({ statusCode: 409, code: 'ALREADY_CHECKED_IN' });
  });

  it('throws ForbiddenError when member status is not ACTIVE', async () => {
    mockRepo.findMemberForCheckin.mockResolvedValue({ ...activeMember, status: 'SUSPENDED' } as any);
    await expect(
      useCase.execute('gym-1', { method: 'MANUAL_STAFF', memberId: 'member-1' }, staffCaller),
    ).rejects.toMatchObject({ code: 'MEMBER_NOT_ACTIVE' });
  });

  it('throws ForbiddenError when membership is expired', async () => {
    mockRepo.findMemberForCheckin.mockResolvedValue({
      ...activeMember,
      expiryDate: new Date('2020-01-01'),
    } as any);
    await expect(
      useCase.execute('gym-1', { method: 'MANUAL_STAFF', memberId: 'member-1' }, staffCaller),
    ).rejects.toMatchObject({ code: 'MEMBERSHIP_EXPIRED' });
  });

  // BUG-0197: production runs in UTC; Manila is UTC+8, so 00:00–08:00 Manila is still the previous date in UTC.
  describe('expiry at a fixed clock, server in UTC, gym in Asia/Manila', () => {
    afterEach(() => jest.useRealTimers());

    const selfCheckIn = (now: string, expiryDate: string) => {
      jest.useFakeTimers({ now: new Date(now) });
      mockRepo.findMemberByUserId.mockResolvedValue({ ...activeMember, expiryDate: new Date(expiryDate) } as any);
      return useCase.execute('gym-1', { method: 'APP_SELF_CHECKIN' }, memberCaller);
    };

    it.each([
      ['00:00', '2026-12-22T16:00:00Z'],
      ['03:00', '2026-12-22T19:00:00Z'],
      ['07:59', '2026-12-22T23:59:00Z'],
      ['08:00', '2026-12-23T00:00:00Z'],
    ])('refuses at %s Manila the day after the expiry date', async (_label, now) => {
      await expect(selfCheckIn(now, '2026-12-22')).rejects.toMatchObject({ code: 'MEMBERSHIP_EXPIRED' });
      expect(mockRepo.createCheckin).not.toHaveBeenCalled();
    });

    it.each([
      ['00:00', '2026-12-21T16:00:00Z'],
      ['12:00', '2026-12-22T04:00:00Z'],
      ['23:59', '2026-12-22T15:59:00Z'],
    ])('allows at %s Manila on the expiry day itself', async (_label, now) => {
      await expect(selfCheckIn(now, '2026-12-22')).resolves.toEqual(newCheckin);
    });
  });

  it('throws ForbiddenError when staff caller lacks checkins.manage', async () => {
    const limited: AuthenticatedUser = { ...staffCaller, permissions: ['checkins.view'] };
    await expect(
      useCase.execute('gym-1', { method: 'MANUAL_STAFF', memberId: 'member-1' }, limited),
    ).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
  });

  it('throws ForbiddenError when gym-level caller targets another gym', async () => {
    await expect(
      useCase.execute('gym-2', { method: 'APP_SELF_CHECKIN' }, memberCaller),
    ).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
  });

  describe('QR_SELF_SCAN', () => {
    it("checks the member in when the scanned code is this gym's check-in QR", async () => {
      await useCase.execute('gym-1', { method: 'QR_SELF_SCAN', qrCodeToken: 'gym-qr-token' }, memberCaller);
      expect(mockRepo.findMemberByUserId).toHaveBeenCalledWith('member-user-1', 'gym-1');
      expect(mockRepo.createCheckin).toHaveBeenCalledWith(expect.objectContaining({ method: 'QR_SELF_SCAN', processedBy: null }));
    });

    it('refuses a self scan without a code', async () => {
      await expect(useCase.execute('gym-1', { method: 'QR_SELF_SCAN' }, memberCaller)).rejects.toMatchObject({ code: 'MISSING_QR_TOKEN' });
      expect(mockRepo.createCheckin).not.toHaveBeenCalled();
    });

    it("refuses a code that is not this gym's", async () => {
      await expect(
        useCase.execute('gym-1', { method: 'QR_SELF_SCAN', qrCodeToken: 'other-gym-token' }, memberCaller),
      ).rejects.toMatchObject({ code: 'INVALID_QR_TOKEN' });
      expect(mockRepo.createCheckin).not.toHaveBeenCalled();
    });

    it('refuses every code when the gym has no check-in QR', async () => {
      mockRepo.findGymForCheckin.mockResolvedValue({ ...gym, checkinQrToken: null } as any);
      await expect(
        useCase.execute('gym-1', { method: 'QR_SELF_SCAN', qrCodeToken: 'gym-qr-token' }, memberCaller),
      ).rejects.toMatchObject({ code: 'INVALID_QR_TOKEN' });
    });

    it('leaves APP_SELF_CHECKIN without a code', async () => {
      await useCase.execute('gym-1', { method: 'APP_SELF_CHECKIN' }, memberCaller);
      expect(mockRepo.createCheckin).toHaveBeenCalled();
    });
  });
});
