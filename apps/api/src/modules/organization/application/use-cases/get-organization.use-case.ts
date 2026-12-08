import { Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../../common/errors';
import { OrganizationRepository } from '../../infrastructure/persistence/organization.repository';
import type { AuthenticatedUser, SystemAdminAuthUser } from '../../../../common/types/auth.types';

/**
 * Org details for the org portal. Readable by system admins and by org tokens for their own
 * organization only. Everyone else gets the same 404 as an unknown slug, so slugs can't be probed.
 */
@Injectable()
export class GetOrganizationUseCase {
  constructor(private readonly repo: OrganizationRepository) {}

  async execute(slug: string, caller: AuthenticatedUser | SystemAdminAuthUser) {
    if (caller.type !== 'org' && caller.type !== 'system_admin') throw notFound();

    const org = await this.repo.findBySlug(slug);
    if (!org) throw notFound();

    if (caller.type === 'org' && caller.organizationId !== org.id) throw notFound();

    return org;
  }
}

function notFound(): NotFoundError {
  return new NotFoundError('Organization not found', 'ORG_NOT_FOUND');
}
