import { Injectable, Logger } from '@nestjs/common';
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

/** Runs inside a repository's transaction, so the change and its audit entry commit together. */
export type AuditInTransaction = (tx: Prisma.TransactionClient) => Promise<void>;

/**
 * Writes the admin audit trail (admin_audit_log, migration 0079). Called from every admin use case that
 * changes something, after its checks pass.
 *
 * - `record(actor, entry, tx)` inside the change's transaction: if the entry can't be written, the change
 *   rolls back.
 * - `recordAfter(actor, entry)` after a change made in a single statement: the change has already
 *   committed, so a failed entry is logged (with the same fields) rather than turned into an error that
 *   would make the admin retry a change that went through.
 */
@Injectable()
export class AdminAuditService {
  private readonly logger = new Logger(AdminAuditService.name);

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

  /** An `AuditInTransaction` hook for a repository method that runs its own transaction. */
  inTransaction(actor: AdminActor, entry: AdminAuditEntry): AuditInTransaction {
    return (tx) => this.record(actor, entry, tx);
  }

  async recordAfter(actor: AdminActor, entry: AdminAuditEntry): Promise<void> {
    try {
      await this.record(actor, entry);
    } catch (err) {
      this.logger.error(
        `admin audit entry not written action=${entry.action} target=${entry.targetType}:${entry.targetId ?? '-'} ` +
          `admin=${actor.adminId}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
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
