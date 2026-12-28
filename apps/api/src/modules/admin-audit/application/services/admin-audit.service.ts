import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { requestContext } from '../../../../common/context/request-context';
import type { AdminAuditAction, AdminAuditTargetType } from '../../../../common/enums';
import { AdminAuditRepository } from '../../infrastructure/persistence/admin-audit.repository';
import type { AdminActor } from '../admin-actor';

/**
 * What changed, as stored in before/after. Ids, statuses, dates, amounts and field names only: never
 * secrets, tokens, or personal data such as names, emails, phone numbers or free-text notes.
 */
export type AdminAuditDetails = Record<string, string | number | boolean | null | string[] | Date>;

export interface AdminAuditEntry {
  action: AdminAuditAction;
  targetType: AdminAuditTargetType;
  targetId: string | null;
  before?: AdminAuditDetails;
  after?: AdminAuditDetails;
}

/**
 * Runs inside a repository's transaction, after the change and with its result, so the change and its audit
 * entry commit together. The repository calls it only when it actually changed something.
 */
export type AuditInTransaction<T = void> = (tx: Prisma.TransactionClient, result: T) => Promise<void>;

/**
 * Writes the admin audit trail (admin_audit_log, migration 0079). Every admin use case that changes something
 * passes an `inTransaction(...)` hook (or calls `record(actor, entry, tx)`) to the repository method that makes
 * the change, which runs it in the change's own transaction: if the entry can't be written, the change rolls
 * back. There is no way to make an admin change without its entry.
 */
@Injectable()
export class AdminAuditService {
  constructor(private readonly repo: AdminAuditRepository) {}

  async record(actor: AdminActor, entry: AdminAuditEntry, tx?: Prisma.TransactionClient): Promise<void> {
    await this.repo.insert(
      {
        adminId: actor.adminId,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        before: toJson(entry.before),
        after: toJson(entry.after),
        ipSubject: actor.ipSubject,
        requestId: requestContext.getRequestId() ?? null,
      },
      tx,
    );
  }

  /**
   * A hook for a repository method that runs the change in a transaction. `entry` is the entry, or builds it
   * from the change's result (for ids or values only known after the write).
   */
  inTransaction<T = void>(actor: AdminActor, entry: AdminAuditEntry | ((result: T) => AdminAuditEntry)): AuditInTransaction<T> {
    return (tx, result) => this.record(actor, typeof entry === 'function' ? entry(result) : entry, tx);
  }
}

function toJson(details: AdminAuditDetails | undefined): Prisma.InputJsonValue | undefined {
  if (!details) return undefined;
  const out: Record<string, string | number | boolean | null | string[]> = {};
  for (const [key, value] of Object.entries(details)) {
    out[key] = value instanceof Date ? value.toISOString() : value;
  }
  return out;
}
