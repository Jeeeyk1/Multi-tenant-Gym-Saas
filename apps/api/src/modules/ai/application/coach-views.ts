import { ValidationError } from '../../../common/errors';
import { AiCoachRole } from '../../../common/enums';
import type { CoachConversationRow, CoachMessageRow, PageCursor } from '../infrastructure/persistence/ai-coach.repository';

export interface CoachConversationView {
  id: string;
  title: string;
  createdAt: Date;
  lastMessageAt: Date;
}

export interface CoachMessageView {
  id: string;
  role: AiCoachRole;
  content: string;
  createdAt: Date;
}

export interface Page<T> {
  items: T[];
  /** Pass as `before` for the next (older) page; null when there is none. */
  nextCursor: string | null;
}

export const toConversationView = (row: CoachConversationRow): CoachConversationView => ({
  id: row.id,
  title: row.title,
  createdAt: row.createdAt,
  lastMessageAt: row.lastMessageAt,
});

export const toMessageView = (row: CoachMessageRow): CoachMessageView => ({
  id: row.id,
  role: row.role as AiCoachRole,
  content: row.content,
  createdAt: row.createdAt,
});

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An opaque keyset cursor: the time and id of the last row on the page. */
export function encodeCursor(at: Date, id: string): string {
  return Buffer.from(`${at.toISOString()}|${id}`, 'utf8').toString('base64url');
}

export function decodeCursor(cursor: string | undefined): PageCursor | undefined {
  if (!cursor) return undefined;
  const [iso, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
  const at = new Date(iso ?? '');
  if (!id || !UUID_PATTERN.test(id) || Number.isNaN(at.getTime())) {
    throw new ValidationError('That page link is not valid', 'INVALID_CURSOR');
  }
  return { at, id };
}
