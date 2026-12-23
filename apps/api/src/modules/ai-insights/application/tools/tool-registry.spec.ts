import { ToolRegistry, type ToolContext } from './tool-registry';
import type { InsightsRepository } from '../../infrastructure/persistence/insights.repository';
import type { MembershipPlansRepository } from '../../../membership-plans/infrastructure/persistence/membership-plans.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = {
  findMembers: jest.fn(),
  runMetric: jest.fn(),
  runTrend: jest.fn(),
  getMemberCheckinStatus: jest.fn(),
} as unknown as jest.Mocked<InsightsRepository>;
const plansRepo = { listByGym: jest.fn() } as unknown as jest.Mocked<MembershipPlansRepository>;

const caller: AuthenticatedUser = {
  type: 'gym',
  sub: 'staff-1',
  gymId: 'gym-1',
  roles: ['MANAGER'],
  permissions: ['insights.query', 'members.create'],
};
const ctx: ToolContext = { gymId: 'gym-1', caller, timeZone: 'Asia/Manila' };

function makeRegistry() {
  return new ToolRegistry(repo, plansRepo);
}

describe('ToolRegistry read tools', () => {
  let registry: ToolRegistry;

  beforeEach(() => {
    jest.clearAllMocks();
    registry = makeRegistry();
  });

  it('does not offer or run action tools (those go through ActionTools)', async () => {
    expect(registry.schemas().map((schema) => schema.name)).not.toContain('suspend_member');
    const result = await registry.execute({ id: 'c1', name: 'suspend_member', input: { member_id: 'm-1' } }, ctx);
    expect(result.isError).toBe(true);
  });

  it('lists only active plans with slimmed fields', async () => {
    plansRepo.listByGym.mockResolvedValue([
      { id: 'p1', name: 'Monthly', price: 500, durationDays: 30, isActive: true },
      { id: 'p2', name: 'Old', price: 100, durationDays: 30, isActive: false },
    ] as never);

    const result = await registry.execute({ id: 'c1', name: 'list_membership_plans', input: {} }, ctx);
    expect(result.data).toEqual([{ id: 'p1', name: 'Monthly', price: 500, durationDays: 30 }]);
  });
});

describe('ToolRegistry revenue tools', () => {
  const staffCtx: ToolContext = { ...ctx, caller: { ...caller, permissions: ['insights.query'] } };
  const ownerCtx: ToolContext = { ...ctx, caller: { ...caller, permissions: ['insights.query', 'reports.view'] } };
  const revenue = { id: 't1', name: 'query_metric', input: { entity: 'renewals', metric: 'sum', field: 'amount' } };

  beforeEach(() => {
    (repo.runMetric as jest.Mock).mockResolvedValue({ value: 12000 });
    (repo.runTrend as jest.Mock).mockResolvedValue([]);
  });

  it('refuses revenue totals for staff without reports.view', async () => {
    const result = await makeRegistry().execute(revenue, staffCtx);
    expect(result.isError).toBe(true);
    expect(repo.runMetric).not.toHaveBeenCalled();
  });

  it('refuses a revenue trend for staff', async () => {
    const result = await makeRegistry().execute(
      { id: 't2', name: 'get_trend', input: { entity: 'renewals', granularity: 'month', field: 'amount' } },
      staffCtx,
    );
    expect(result.isError).toBe(true);
    expect(repo.runTrend).not.toHaveBeenCalled();
  });

  it('still lets staff count renewals', async () => {
    const result = await makeRegistry().execute({ id: 't3', name: 'query_metric', input: { entity: 'renewals', metric: 'count' } }, staffCtx);
    expect(result.isError).toBe(false);
  });

  it('answers revenue for the owner', async () => {
    const result = await makeRegistry().execute(revenue, ownerCtx);
    expect(result).toMatchObject({ isError: false, data: { value: 12000 } });
  });
});

describe("ToolRegistry dates use the gym's timezone", () => {
  const memberId = 'a1b2c3d4-0000-4000-8000-000000000009';

  beforeEach(() => {
    jest.clearAllMocks();
    // 01:30 on Thu 24 Dec in Manila; the UTC date is still 23 Dec.
    jest.useFakeTimers({ now: new Date('2026-12-23T17:30:00Z'), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    (repo.runMetric as jest.Mock).mockResolvedValue({ value: 3 });
    (repo.runTrend as jest.Mock).mockResolvedValue({ rows: [] });
    (repo.getMemberCheckinStatus as jest.Mock).mockResolvedValue({ found: true });
  });
  afterEach(() => jest.useRealTimers());

  it('checks a member\'s check-ins on the gym\'s today by default', async () => {
    await makeRegistry().execute({ id: 'c1', name: 'get_member_checkin_status', input: { member_id: memberId } }, ctx);
    expect(repo.getMemberCheckinStatus).toHaveBeenCalledWith('gym-1', memberId, '2026-12-24', 'Asia/Manila');
  });

  it('keeps the system prompt free of the date, and tells the model times are gym-local', () => {
    const prompt = makeRegistry().systemPrompt();
    expect(prompt).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(prompt).toContain('"yesterday" | "this_week" | "last_week" | "this_month" | "last_month"');
    expect(prompt).toContain("Times in tool results are already in the gym's local time");
    expect(prompt).toContain('previousCheckIn');
    expect(makeRegistry().systemPrompt()).toBe(prompt);
  });

  it('passes a yesterday preset through to the metric with the gym day', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-23T17:30:00Z'), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    try {
      await makeRegistry().execute(
        { id: 'c1', name: 'query_metric', input: { entity: 'checkins', metric: 'count', date_range: { preset: 'yesterday' } } },
        ctx,
      );
    } finally {
      jest.useRealTimers();
    }
    expect(repo.runMetric).toHaveBeenCalledWith(
      'gym-1',
      expect.objectContaining({ range: { gte: new Date('2026-12-22T16:00:00.000Z'), lte: new Date('2026-12-23T15:59:59.999Z') } }),
    );
  });

  it('returns the calendar days a preset covered, so the answer can quote them', async () => {
    (repo.runMetric as jest.Mock).mockResolvedValue({ value: 4 });
    jest.useFakeTimers({ now: new Date('2026-12-23T17:30:00Z'), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    let result;
    try {
      result = await makeRegistry().execute(
        { id: 'c1', name: 'query_metric', input: { entity: 'checkins', metric: 'count', date_range: { preset: 'last_week' } } },
        ctx,
      );
    } finally {
      jest.useRealTimers();
    }
    expect(result.data).toEqual({ value: 4, period: { from: '2026-12-14', to: '2026-12-20', timeZone: 'Asia/Manila' } });
  });

  it('tells the model to quote the period dates rather than work them out', () => {
    expect(makeRegistry().systemPrompt()).toContain('query_metric results include "period"');
  });

  it('passes a given day through, and refuses one that is not a real YYYY-MM-DD date', async () => {
    await makeRegistry().execute(
      { id: 'c1', name: 'get_member_checkin_status', input: { member_id: memberId, date: '2026-12-20' } },
      ctx,
    );
    expect(repo.getMemberCheckinStatus).toHaveBeenCalledWith('gym-1', memberId, '2026-12-20', 'Asia/Manila');

    const bad = await makeRegistry().execute(
      { id: 'c2', name: 'get_member_checkin_status', input: { member_id: memberId, date: '2026-02-30' } },
      ctx,
    );
    expect(bad).toMatchObject({ isError: true, content: { content: '"date" must be a date in YYYY-MM-DD' } });
  });

  it("counts today's check-ins from the gym's midnight", async () => {
    await makeRegistry().execute(
      { id: 'c1', name: 'query_metric', input: { entity: 'checkins', metric: 'count', date_range: { preset: 'today' } } },
      ctx,
    );
    expect(repo.runMetric).toHaveBeenCalledWith('gym-1', expect.objectContaining({ range: { gte: new Date('2026-12-23T16:00:00Z') } }));
  });

  it("buckets a trend in the gym's timezone", async () => {
    await makeRegistry().execute({ id: 'c1', name: 'get_trend', input: { entity: 'checkins', granularity: 'week' } }, ctx);
    expect(repo.runTrend).toHaveBeenCalledWith('gym-1', expect.objectContaining({ timeZone: 'Asia/Manila' }));
  });
});
