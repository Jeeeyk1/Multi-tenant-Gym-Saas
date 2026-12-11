import { BadgesService } from './badges.service';
import type { BadgesRepository } from './infrastructure/persistence/badges.repository';
import type { CheckAutoBadgesUseCase } from './application/use-cases/check-auto-badges.use-case';
import type { CheckMilestoneBadgeUseCase } from './application/use-cases/check-milestone-badge.use-case';
import type { LadderService } from './application/ladder.service';

// Only the two reads the streak needs: any other repository call (such as awarding a badge) would throw.
const mockRepo = {
  getOverloadWeekResults: jest.fn(),
  getDeloadWeeks: jest.fn(),
} as unknown as jest.Mocked<BadgesRepository>;
const checkAuto = { execute: jest.fn() } as unknown as jest.Mocked<CheckAutoBadgesUseCase>;
const checkMilestone = { execute: jest.fn() } as unknown as jest.Mocked<CheckMilestoneBadgeUseCase>;
const ladders = { ensureDefaultLadders: jest.fn() } as unknown as jest.Mocked<LadderService>;

const week = (weekStart: string, improved: boolean) => ({ weekStart, muscleGroup: 'chest', improved, comparable: true });

describe('BadgesService.overloadWeekStreak', () => {
  const service = new BadgesService(checkAuto, checkMilestone, mockRepo, ladders);

  beforeEach(() => jest.resetAllMocks());

  it('counts the streak by the badge rule from 16 weeks of reads, without judging badges', async () => {
    // Wednesday Dec 2, 2026: this week (Nov 30) and last improved, Nov 16 was a deload (pauses), Nov 9 improved,
    // Nov 2 didn't (ends the streak).
    mockRepo.getOverloadWeekResults.mockResolvedValue([
      week('2026-11-30', true),
      week('2026-11-23', true),
      week('2026-11-09', true),
      week('2026-11-02', false),
    ]);
    mockRepo.getDeloadWeeks.mockResolvedValue(['2026-11-16']);

    const streak = await service.overloadWeekStreak('member-1', 'Asia/Manila', '2026-12-02');

    expect(streak).toBe(3);
    expect(mockRepo.getOverloadWeekResults).toHaveBeenCalledWith(
      'member-1',
      'Asia/Manila',
      new Date('2026-08-09T00:00:00Z'),
    );
    expect(mockRepo.getDeloadWeeks).toHaveBeenCalledWith('member-1', '2026-08-10');
    expect(checkAuto.execute).not.toHaveBeenCalled();
    expect(checkMilestone.execute).not.toHaveBeenCalled();
  });

  it('is 0 with no strength training', async () => {
    mockRepo.getOverloadWeekResults.mockResolvedValue([]);
    mockRepo.getDeloadWeeks.mockResolvedValue([]);

    await expect(service.overloadWeekStreak('member-1', 'UTC', '2026-12-02')).resolves.toBe(0);
  });
});
