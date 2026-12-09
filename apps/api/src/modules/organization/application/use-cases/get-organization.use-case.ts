import { Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../../common/errors';
import { OrganizationRepository } from '../../infrastructure/persistence/organization.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

/**
 * Org details for the org portal. Readable by org tokens for their own organization only.
 * Everyone else gets the same 404 as an unknown slug, so slugs can't be probed. (System admin
 * tokens never reach this route: JwtAuthGuard accepts user tokens only.)
 */
@Injectable()
export class GetOrganizationUseCase {
  constructor(private readonly repo: OrganizationRepository) {}

  async execute(slug: string, caller: AuthenticatedUser) {
    if (caller.type !== 'org') throw notFound();

    const org = await this.repo.findBySlug(slug);
    if (!org || caller.organizationId !== org.id) throw notFound();

    return org;
  }

  /** The caller's own organization, from the id in their org token (GET /organizations/me). */
  async executeForCaller(caller: AuthenticatedUser) {
    if (caller.type !== 'org') throw notFound();

    const org = await this.repo.findById(caller.organizationId);
    if (!org) throw notFound();

    return org;
  }
}

function notFound(): NotFoundError {
  return new NotFoundError('Organization not found', 'ORG_NOT_FOUND');
}
