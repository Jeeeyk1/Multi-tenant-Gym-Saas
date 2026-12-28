import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../common/prisma/prisma.service';

export interface AdminAuditRow {
  adminId: string;
  action: string;
  targetType: string;
  targetId: string | null;
  before: Prisma.InputJsonValue | undefined;
  after: Prisma.InputJsonValue | undefined;
  ipSubject: string | null;
  requestId: string | null;
}

/** Inserts and reads only: admin_audit_log is append-only (a trigger refuses UPDATE, DELETE and TRUNCATE). */
@Injectable()
export class AdminAuditRepository {
  constructor(private readonly prisma: PrismaService) {}

  async insert(row: AdminAuditRow, tx?: Prisma.TransactionClient): Promise<void> {
    await (tx ?? this.prisma).adminAuditLog.create({ data: row, select: { id: true } });
  }

  list(page: number, limit: number, filters: { targetType?: string; targetId?: string } = {}) {
    const where: Prisma.AdminAuditLogWhereInput = {
      ...(filters.targetType ? { targetType: filters.targetType } : {}),
      ...(filters.targetId ? { targetId: filters.targetId } : {}),
    };
    return this.prisma.$transaction([
      this.prisma.adminAuditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          adminId: true,
          action: true,
          targetType: true,
          targetId: true,
          before: true,
          after: true,
          ipSubject: true,
          requestId: true,
          createdAt: true,
        },
      }),
      this.prisma.adminAuditLog.count({ where }),
    ]);
  }
}
