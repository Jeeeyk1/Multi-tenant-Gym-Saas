import { Injectable } from '@nestjs/common';
import type { AdminAuditTargetType } from '../../../../common/enums';
import { AdminAuditRepository } from '../../infrastructure/persistence/admin-audit.repository';

const DEFAULT_LIMIT = 50;

/** The admin audit trail, newest first, for the admin console. Read-only: entries are never edited or removed. */
@Injectable()
export class ListAdminAuditLogUseCase {
  constructor(private readonly repo: AdminAuditRepository) {}

  async execute(query: { page?: number; limit?: number; targetType?: AdminAuditTargetType; targetId?: string }) {
    const page = query.page ?? 1;
    const limit = query.limit ?? DEFAULT_LIMIT;
    const [entries, total] = await this.repo.list(page, limit, { targetType: query.targetType, targetId: query.targetId });
    return { entries, total, page, limit, pages: Math.ceil(total / limit) };
  }
}
