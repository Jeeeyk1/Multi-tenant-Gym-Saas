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
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

@Controller('organizations')
export class OrganizationController {
  constructor(
    private readonly createOrganization: CreateOrganizationUseCase,
    private readonly getOrganization: GetOrganizationUseCase,
  ) {}

  /**
   * POST /organizations
   * System admin only. Registers a new organization and owner account.
   * The owner's activation link is emailed to them, never returned.
   */
  @Post()
  @UseGuards(SystemAdminGuard)
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateOrganizationDto) {
    return this.createOrganization.execute(dto);
  }

  /**
   * GET /organizations/me
   * The org token's own organization (the org portal). Declared before :slug so "me" isn't read as a slug;
   * an organization whose slug is "me" gets the same answer either way, since only one's own org is readable.
   */
  @Get('me')
  @UseGuards(JwtAuthGuard)
  getMine(@CurrentUser() user: AuthenticatedUser) {
    return this.getOrganization.executeForCaller(user);
  }

  /**
   * GET /organizations/:slug
   * Org tokens for their own organization. Anyone else gets 404.
   */
  @Get(':slug')
  @UseGuards(JwtAuthGuard)
  getBySlug(@Param('slug') slug: string, @CurrentUser() user: AuthenticatedUser) {
    return this.getOrganization.execute(slug, user);
  }
}
