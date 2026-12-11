import { IsUUID } from 'class-validator';

export class AssignRoleDto {
  @IsUUID('loose')
  roleId?: string;
}
