import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard';
import { SystemAdminGuard } from '../../../admin/presentation/guards/system-admin.guard';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator';
import { CreateOrganizationUseCase } from '../../application/use-cases/create-organization.use-case';
import { GetOrganizationUseCase } from '../../application/use-cases/get-organization.use-case';
import { CreateOrganizationDto } from '../dto/create-organization.dto';
import type { AuthenticatedUser, SystemAdminAuthUser } from '../../../../common/types/auth.types';

@Controller('organizations')
export class OrganizationController {
  constructor(
    private readonly createOrganization: CreateOrganizationUseCase,
    private readonly getOrganization: GetOrganizationUseCase,
  ) {}

  /**
   * POST /organizations
   * System admin only. Registers a new organization and owner account.
   * Returns the invite token so the admin can relay it to the owner.
   */
  @Post()
  @UseGuards(SystemAdminGuard)
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateOrganizationDto) {
    return this.createOrganization.execute(dto);
  }

  /**
   * GET /organizations/:slug
   * Org tokens for their own organization, and system admins. Anyone else gets 404.
   */
  @Get(':slug')
  @UseGuards(JwtAuthGuard)
  getBySlug(@Param('slug') slug: string, @CurrentUser() user: AuthenticatedUser | SystemAdminAuthUser) {
    return this.getOrganization.execute(slug, user);
  }
}
