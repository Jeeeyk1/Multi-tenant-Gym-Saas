import { Logger } from '@nestjs/common';
import {
  DeleteCoachConversationUseCase,
  GetCoachConversationUseCase,
  ListCoachConversationsUseCase,
  RenameCoachConversationUseCase,
} from './coach-conversations.use-cases';
import { decodeCursor, encodeCursor } from '../../coach-views';
import type { AiCoachRepository } from '../../../infrastructure/persistence/ai-coach.repository';
import { AiCoachRole } from '../../../../../common/enums';

const repo = {
  listConversations: jest.fn(),
  findConversation: jest.fn(),
  listMessages: jest.fn(),
  saveExchange: jest.fn(),
  renameConversation: jest.fn(),
  deleteConversation: jest.fn(),
  loadContext: jest.fn(),
} as unknown as jest.Mocked<AiCoachRepository>;

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const convo = (n: number) => ({ id: id(n), title: `Chat ${n}`, createdAt: new Date(n * 1000), lastMessageAt: new Date(n * 1000) });
const message = (n: number) => ({
  id: id(n),
  role: n % 2 ? AiCoachRole.USER : AiCoachRole.ASSISTANT,
  content: `m${n}`,
  createdAt: new Date(n * 1000),
});

beforeAll(() => jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined));
beforeEach(() => jest.resetAllMocks());

describe('coach cursors', () => {
  it('round-trips and refuses tampered cursors', () => {
    const at = new Date('2026-12-09T01:02:03.456Z');
    expect(decodeCursor(encodeCursor(at, id(1)))).toEqual({ at, id: id(1) });
    expect(decodeCursor(undefined)).toBeUndefined();
    expect(() => decodeCursor('not-a-cursor')).toThrow(expect.objectContaining({ code: 'INVALID_CURSOR', statusCode: 422 }));
    expect(() => decodeCursor(Buffer.from('2026-12-09|nope').toString('base64url'))).toThrow(
      expect.objectContaining({ code: 'INVALID_CURSOR' }),
    );
  });
});

describe('ListCoachConversationsUseCase', () => {
  const list = (opts = {}) => new ListCoachConversationsUseCase(repo).execute('m-1', 'gym-1', opts);

  it('pages most recent first, scoped to the member and gym', async () => {
    repo.listConversations.mockResolvedValue([convo(3), convo(2), convo(1)]);
    const page = await list({ limit: 2 });
    expect(repo.listConversations).toHaveBeenCalledWith('m-1', 'gym-1', 3, undefined);
    expect(page.items.map((c) => c.id)).toEqual([id(3), id(2)]);
    expect(decodeCursor(page.nextCursor!)).toEqual({ at: convo(2).lastMessageAt, id: id(2) });

    repo.listConversations.mockResolvedValue([convo(1)]);
    const next = await list({ limit: 2, before: page.nextCursor! });
    expect(repo.listConversations).toHaveBeenLastCalledWith('m-1', 'gym-1', 3, { at: convo(2).lastMessageAt, id: id(2) });
    expect(next.nextCursor).toBeNull();
  });

  it('caps the page size', async () => {
    repo.listConversations.mockResolvedValue([]);
    await list({ limit: 500 });
    expect(repo.listConversations).toHaveBeenCalledWith('m-1', 'gym-1', 51, undefined);
    await list();
    expect(repo.listConversations).toHaveBeenLastCalledWith('m-1', 'gym-1', 21, undefined);
  });
});

describe('GetCoachConversationUseCase', () => {
  const get = (opts = {}) => new GetCoachConversationUseCase(repo).execute('m-1', 'gym-1', id(9), opts);

  it("404s for another member's or gym's chat", async () => {
    repo.findConversation.mockResolvedValue(null);
    await expect(get()).rejects.toMatchObject({ statusCode: 404, code: 'COACH_CONVERSATION_NOT_FOUND' });
    expect(repo.findConversation).toHaveBeenCalledWith(id(9), 'm-1', 'gym-1');
    expect(repo.listMessages).not.toHaveBeenCalled();
  });

  it('returns a page oldest first, with a cursor to older messages', async () => {
    repo.findConversation.mockResolvedValue(convo(9));
    repo.listMessages.mockResolvedValue([message(4), message(3), message(2)]);
    const page = await get({ limit: 2 });
    expect(repo.listMessages).toHaveBeenCalledWith(id(9), 3, undefined);
    expect(page.conversation.id).toBe(id(9));
    expect(page.items.map((m) => m.content)).toEqual(['m3', 'm4']);
    expect(decodeCursor(page.nextCursor!)).toEqual({ at: message(3).createdAt, id: id(3) });
  });
});

describe('RenameCoachConversationUseCase', () => {
  const rename = (title: string) => new RenameCoachConversationUseCase(repo).execute('m-1', 'gym-1', id(1), title);

  it('renames with inner spaces collapsed', async () => {
    repo.renameConversation.mockResolvedValue({ ...convo(1), title: 'Leg day plan' });
    await expect(rename('  Leg   day plan ')).resolves.toMatchObject({ title: 'Leg day plan' });
    expect(repo.renameConversation).toHaveBeenCalledWith(id(1), 'm-1', 'gym-1', 'Leg day plan');
  });

  it('refuses a blank title and 404s for a chat that is not theirs', async () => {
    await expect(rename('   ')).rejects.toMatchObject({ code: 'COACH_TITLE_REQUIRED' });
    repo.renameConversation.mockResolvedValue(null);
    await expect(rename('New')).rejects.toMatchObject({ code: 'COACH_CONVERSATION_NOT_FOUND' });
  });
});

describe('DeleteCoachConversationUseCase', () => {
  const remove = () => new DeleteCoachConversationUseCase(repo).execute('m-1', 'gym-1', id(1));

  it('deletes only within the member and gym', async () => {
    repo.deleteConversation.mockResolvedValue(true);
    await expect(remove()).resolves.toBeUndefined();
    expect(repo.deleteConversation).toHaveBeenCalledWith(id(1), 'm-1', 'gym-1');
    repo.deleteConversation.mockResolvedValue(false);
    await expect(remove()).rejects.toMatchObject({ statusCode: 404 });
  });
});
