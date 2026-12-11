import { HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  ReadTagValuesDto,
  TagValueConsumer,
  TagValueMode,
} from './dto/read-tag-values.dto';
import { TagMetadataCache } from './tag-metadata-cache.service';
import { simulateTagValue, simulationFrozen } from './tag-simulation';
import { TagValueCollector } from './tag-value-collector.service';
import { StoredTagValue, TagValueStore } from './tag-value-store.service';
import { TAG_STALE_AFTER_MS } from './tag-values.constants';
import { isLiveDatasourceType, tagValueKey } from './tag-value-key';
import { isClientOnlyVariable } from './internal/internal-variable';

export interface TagValueReading {
  value: unknown;
  quality: string;
  timestamp: string;
  datasourceId: string;
}

export interface TagValuesResponse {
  projectId: string;
  mode: TagValueMode;
  consumer: TagValueConsumer;
  timestamp: string;
  /** Latest reading per requested tag ID; tags without a reading are omitted. */
  values: Record<string, TagValueReading>;
  /** Datasources that could not be read (PLC offline, project state, ...). */
  errors: Array<{ datasourceId: string; message: string }>;
}

interface RequestedTag {
  id: string;
  /** Key of the tag's value in the store (see tagValueKey). */
  valueKey: string;
  address: string;
  dataType: string;
  config: Prisma.JsonValue;
}

interface DatasourceGroup {
  type: string;
  config: Prisma.JsonValue;
  tags: RequestedTag[];
}

/**
 * Serves live values for exactly the tags a client needs, typically the ones
 * bound on the open screen. OPC UA values come from the shared store that
 * TagValueCollector keeps fresh; a request only reads the PLC for values that
 * are not stored yet.
 */
@Injectable()
export class TagValuesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: TagValueStore,
    private readonly collector: TagValueCollector,
    private readonly tagMetadata: TagMetadataCache,
  ) {}

  async read(
    projectId: string,
    dto: ReadTagValuesDto,
  ): Promise<TagValuesResponse> {
    const mode = dto.mode ?? 'live';
    const consumer = dto.consumer ?? 'designer';
    const response: TagValuesResponse = {
      projectId,
      mode,
      consumer,
      timestamp: new Date().toISOString(),
      values: {},
      errors: [],
    };
    const tagIds = [...new Set(dto.tagIds)];
    if (!tagIds.length) return response;

    const [project, tags] = await Promise.all([
      // Not cached: starting/stopping a project must take effect at once.
      this.prisma.project.findUnique({
        where: { id: projectId },
        select: { status: true, runtimeSimulation: true },
      }),
      // Scoped to the project: IDs of other projects' tags are ignored.
      this.tagMetadata.resolve(projectId, tagIds),
    ]);
    if (!project) throw new NotFoundException('Project not found');

    const groups = new Map<string, DatasourceGroup>();
    // Session variables have no value on the server (see assertServerTag).
    const serverTags = tags.filter(
      (tag) => !isClientOnlyVariable(tag.datasource.type, tag.config),
    );
    for (const { datasourceId, datasource, ...tag } of serverTags) {
      const group = groups.get(datasourceId) ?? {
        type: datasource.type.trim().toUpperCase(),
        config: datasource.config,
        tags: [],
      };
      group.tags.push({
        ...tag,
        valueKey: tagValueKey({ ...tag, datasource }),
      });
      groups.set(datasourceId, group);
    }

    await Promise.all(
      Array.from(groups, ([datasourceId, group]) => {
        // SIMULATOR tags are generated here in every mode (no connection is
        // opened, so the project state does not matter); live datasources
        // are read only in live mode.
        if (group.type === 'SIMULATOR') {
          this.readSimulated(
            datasourceId,
            group.tags,
            response,
            simulationFrozen(consumer, project.runtimeSimulation),
          );
          return undefined;
        }
        if (mode === 'simulator') return undefined;
        return isLiveDatasourceType(group.type)
          ? this.readLive(
              datasourceId,
              group,
              consumer,
              project.status,
              response,
            )
          : undefined;
      }),
    );
    return response;
  }

  private readSimulated(
    datasourceId: string,
    tags: RequestedTag[],
    response: TagValuesResponse,
    frozen: boolean,
  ): void {
    const now = Date.now();
    const timestamp = new Date(now).toISOString();
    for (const tag of tags) {
      response.values[tag.id] = {
        value: simulateTagValue(tag.dataType, tag.config, now, frozen),
        quality: 'GOOD',
        timestamp,
        datasourceId,
      };
    }
  }

  private async readLive(
    datasourceId: string,
    group: DatasourceGroup,
    consumer: TagValueConsumer,
    projectStatus: string,
    response: TagValuesResponse,
  ): Promise<void> {
    const blocked = connectionBlocked(consumer, projectStatus);
    if (blocked) {
      response.errors.push({ datasourceId, message: blocked });
      return;
    }

    const nodeIds = [...new Set(group.tags.map((tag) => tag.valueKey))];
    const now = Date.now();
    const watched = await this.store.watch(datasourceId, nodeIds, now);
    const fresh = new Map<string, StoredTagValue>();
    for (const [nodeId, value] of watched.values) {
      // A subscription only reports changes: while it is live, an old readAt
      // just means the value has not changed.
      if (watched.live || now - value.readAt <= TAG_STALE_AFTER_MS)
        fresh.set(nodeId, value);
    }

    let error = watched.error;
    const missing = nodeIds.filter((nodeId) => !fresh.has(nodeId));
    // While a read error is recent it is reported, not retried per request.
    if (missing.length && !error) {
      try {
        const read = await this.collector.readMissing(
          datasourceId,
          group.config,
          missing,
          group.type,
        );
        for (const [nodeId, value] of read) fresh.set(nodeId, value);
      } catch (readError) {
        error =
          readError instanceof HttpException
            ? readError.message
            : `${group.type === 'OPC_UA' ? 'OPC UA' : 'PLC'} read failed`;
      }
    }
    if (error) response.errors.push({ datasourceId, message: error });

    for (const tag of group.tags) {
      const reading = fresh.get(tag.valueKey);
      if (!reading) continue;
      response.values[tag.id] = {
        value: reading.value,
        quality: reading.quality,
        timestamp: reading.timestamp,
        datasourceId,
      };
    }
  }
}

/** Designer and runtime never share a PLC connection for the same project. */
export function connectionBlocked(
  consumer: TagValueConsumer,
  projectStatus: string,
): string | undefined {
  if (consumer === 'designer' && projectStatus === 'RUNNING')
    return 'Stop the project before connecting to OPC UA from Designer';
  if (consumer === 'runtime' && projectStatus !== 'RUNNING')
    return 'Project must be running before the runtime can connect to OPC UA';
  return undefined;
}
