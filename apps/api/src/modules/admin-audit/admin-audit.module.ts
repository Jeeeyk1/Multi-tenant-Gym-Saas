import { Module } from '@nestjs/common';
import { ClientIpService } from '../../common/rate-limiter/client-ip.service';
import { AdminAuditService } from './application/services/admin-audit.service';
import { ListAdminAuditLogUseCase } from './application/use-cases/list-admin-audit-log.use-case';
import { AdminAuditRepository } from './infrastructure/persistence/admin-audit.repository';
import { AdminAuditController } from './presentation/controllers/admin-audit.controller';

/**
 * The admin audit trail. Imported by every module whose use cases change something through the admin API
 * (admin, billing, leads, organization); it imports none of them, so there is no cycle.
 */
@Module({
  controllers: [AdminAuditController],
  providers: [AdminAuditRepository, AdminAuditService, ListAdminAuditLogUseCase, ClientIpService],
  exports: [AdminAuditService, ClientIpService],
})
export class AdminAuditModule {}
