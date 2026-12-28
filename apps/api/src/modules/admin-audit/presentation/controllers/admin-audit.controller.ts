import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { SystemAdminGuard } from '../../../admin/presentation/guards/system-admin.guard';
import { ListAdminAuditLogUseCase } from '../../application/use-cases/list-admin-audit-log.use-case';
import { ListAdminAuditLogQueryDto } from '../dto/list-admin-audit-log-query.dto';

/** Read-only. There is deliberately no route that edits or deletes an entry. */
@Controller('admin/audit-log')
@UseGuards(SystemAdminGuard)
export class AdminAuditController {
  constructor(private readonly listAuditLog: ListAdminAuditLogUseCase) {}

  /** GET /admin/audit-log?page&limit&targetType&targetId — newest first. */
  @Get()
  list(@Query() query: ListAdminAuditLogQueryDto) {
    return this.listAuditLog.execute(query);
  }
}
