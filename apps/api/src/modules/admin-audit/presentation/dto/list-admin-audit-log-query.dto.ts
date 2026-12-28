import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { PageQueryDto } from '../../../../common/dto/pagination-query.dto';
import { AdminAuditTargetType } from '../../../../common/enums';

/** `GET /admin/audit-log?page&limit&targetType&targetId` */
export class ListAdminAuditLogQueryDto extends PageQueryDto {
  @IsOptional()
  @IsEnum(AdminAuditTargetType)
  targetType?: AdminAuditTargetType;

  @IsOptional()
  @IsUUID()
  targetId?: string;
}
