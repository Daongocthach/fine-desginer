import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  TAG_METADATA_IDLE_MS,
  TAG_METADATA_MIN_RELOAD_MS,
  TAG_METADATA_TTL_MS,
} from './tag-values.constants';

export interface CachedTag {
  id: string;
  datasourceId: string;
  address: string;
  dataType: string;
  config: Prisma.JsonValue;
  datasource: { type: string; config: Prisma.JsonValue };
}

interface Entry {
  loadedAt: number;
  lastUsedAt: number;
  tags: Promise<Map<string, CachedTag>>;
}

/**
 * Tag metadata (address, type, connection config) per project, so a live-value
 * request for thousands of tags does not query the database every time.
 *
 * Changes made through this API instance invalidate the cache immediately.
 * Changes made through another instance are picked up after
 * TAG_METADATA_TTL_MS, or sooner when a client asks for a tag ID the cached
 * project does not know yet (e.g. a tag that was just created).
 */
@Injectable()
export class TagMetadataCache {
  private readonly projects = new Map<string, Entry>();

  constructor(private readonly prisma: PrismaService) {}

  /** The requested tags that belong to the project; unknown IDs are ignored. */
  async resolve(
    projectId: string,
    tagIds: string[],
    now = Date.now(),
  ): Promise<CachedTag[]> {
    let entry = this.entry(projectId, now);
    let tags = await entry.tags;
    const unknown = tagIds.some((id) => !tags.has(id));
    if (unknown && now - entry.loadedAt >= TAG_METADATA_MIN_RELOAD_MS) {
      entry = this.load(projectId, now);
      tags = await entry.tags;
    }
    const found: CachedTag[] = [];
    for (const id of tagIds) {
      const tag = tags.get(id);
      if (tag) found.push(tag);
    }
    return found;
  }

  /** Forgets one project, or every project when called without an ID. */
  invalidate(projectId?: string): void {
    if (projectId) this.projects.delete(projectId);
    else this.projects.clear();
  }

  private entry(projectId: string, now: number): Entry {
    const current = this.projects.get(projectId);
    if (current && now - current.loadedAt < TAG_METADATA_TTL_MS) {
      current.lastUsedAt = now;
      return current;
    }
    return this.load(projectId, now);
  }

  private load(projectId: string, now: number): Entry {
    this.evictIdle(now);
    const entry: Entry = {
      loadedAt: now,
      lastUsedAt: now,
      tags: this.prisma.tag
        .findMany({
          where: { projectId },
          select: {
            id: true,
            datasourceId: true,
            address: true,
            dataType: true,
            config: true,
            datasource: { select: { type: true, config: true } },
          },
        })
        .then((rows) => new Map(rows.map((row) => [row.id, row]))),
    };
    this.projects.set(projectId, entry);
    // A failed load must not be served from the cache.
    entry.tags.catch(() => {
      if (this.projects.get(projectId) === entry)
        this.projects.delete(projectId);
    });
    return entry;
  }

  private evictIdle(now: number): void {
    for (const [projectId, entry] of this.projects) {
      if (now - entry.lastUsedAt > TAG_METADATA_IDLE_MS)
        this.projects.delete(projectId);
    }
  }
}
