import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { ReleasesService } from '../hmi/releases.service';
import {
  buildRuntimeAccessPolicy,
  policyFromSnapshot,
  type RuntimeAccessPolicy,
} from './runtime-access-policy';

export type {
  RuntimeAccessPolicy,
  RuntimePolicyRole,
} from './runtime-access-policy';
export { buildRuntimeAccessPolicy } from './runtime-access-policy';

const CACHE_LIMIT = 200;

/**
 * Policy the runtime applies: the one of the active release, else (nothing
 * published yet, or a release from before policies were published) the
 * project's current settings. Published policies are cached by release id.
 */
@Injectable()
export class RuntimePolicyService {
  private readonly cache = new Map<string, RuntimeAccessPolicy | null>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly releases: ReleasesService,
  ) {}

  async current(projectId: string): Promise<RuntimeAccessPolicy> {
    const releaseId = await this.releases.activeId(projectId);
    const published = releaseId ? await this.published(releaseId) : null;
    return published ?? buildRuntimeAccessPolicy(this.prisma, projectId);
  }

  private async published(
    releaseId: string,
  ): Promise<RuntimeAccessPolicy | null> {
    if (this.cache.has(releaseId)) return this.cache.get(releaseId) ?? null;
    const rows = await this.prisma.$queryRaw<Array<{ access: unknown }>>`
      SELECT "snapshot" -> 'runtimeAccess' AS "access" FROM "project_publications" WHERE "id" = ${releaseId}::uuid`;
    const policy = policyFromSnapshot(rows[0]?.access) ?? null;
    if (this.cache.size >= CACHE_LIMIT) this.cache.clear();
    this.cache.set(releaseId, policy);
    return policy;
  }
}
