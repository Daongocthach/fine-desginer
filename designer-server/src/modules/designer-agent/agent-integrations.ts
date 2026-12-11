import { ModuleRef } from '@nestjs/core';
import { type AgentToolContext, type BrowsedNode } from './tools/agent-tools';
import type { AgentDatabase } from './tools/data-table';
import type { AgentTranslator } from './tools/glossary';

/** Optional modules the agent uses when present: databases, 3D models, OPC UA browsing, localization. */
export class AgentIntegrations {
  constructor(private readonly moduleRef?: ModuleRef) {}

  /**
   * Schema and read-only queries of the project database connections,
   * resolved lazily like `browser`.
   */
  database(projectId: string): AgentDatabase | undefined {
    const moduleRef = this.moduleRef;
    if (!moduleRef) return undefined;
    const services = async () => {
      const [{ DatabaseConnectionsService }, { DatabaseQueryService }] =
        await Promise.all([
          import('../database-connections/database-connections.service'),
          import('../database-connections/query/database-query.service'),
        ]);
      return {
        connections: moduleRef.get(DatabaseConnectionsService, {
          strict: false,
        }),
        query: moduleRef.get(DatabaseQueryService, { strict: false }),
      };
    };
    return {
      schema: async (connectionId) => {
        const result = await (
          await services()
        ).connections.readSchema(projectId, connectionId);
        return {
          success: result.success,
          tables: result.tables,
          truncated: result.truncated,
          message: result.message,
        };
      },
      query: async (connectionId, sql, maxRows) =>
        (await services()).query.execute({
          projectId,
          connectionId,
          sql,
          maxRows,
          includeDetail: true,
        }),
    };
  }

  /**
   * OPC UA browsing through the datasource service, resolved lazily so this
   * module does not load the OPC UA client unless a tool browses.
   */
  modelParts(projectId: string): AgentToolContext['modelParts'] {
    const moduleRef = this.moduleRef;
    if (!moduleRef) return undefined;
    return async (ref) => {
      const { ModelAssetsService } =
        await import('../hmi/model-assets.service');
      return moduleRef
        .get(ModelAssetsService, { strict: false })
        .parts(projectId, ref);
    };
  }

  /** Joint detection of project models through the model asset service, resolved lazily. */
  modelJoints(projectId: string): AgentToolContext['modelJoints'] {
    const moduleRef = this.moduleRef;
    if (!moduleRef) return undefined;
    return async (ref, parts, base) => {
      const { ModelAssetsService } =
        await import('../hmi/model-assets.service');
      return moduleRef
        .get(ModelAssetsService, { strict: false })
        .joints(projectId, ref, parts, base);
    };
  }

  /** Project models by name with their size, for laying out scenes; resolved lazily. */
  modelLibrary(projectId: string): AgentToolContext['modelLibrary'] {
    const moduleRef = this.moduleRef;
    if (!moduleRef) return undefined;
    const service = async () => {
      const { ModelAssetsService } =
        await import('../hmi/model-assets.service');
      return moduleRef.get(ModelAssetsService, { strict: false });
    };
    return {
      describe: async (ref) => (await service()).describe(projectId, ref),
      names: async () => (await service()).names(projectId),
      equipment: async (url) => {
        const stored = await (await service()).modelFile(projectId, url);
        if (stored?.format !== 'glb') return undefined;
        const [{ readFile }, { readEquipmentTag }] = await Promise.all([
          import('node:fs/promises'),
          import('../hmi/equipment/store-generated'),
        ]);
        const bytes = await readFile(stored.file).catch(() => undefined);
        return bytes && readEquipmentTag(bytes);
      },
    };
  }

  /** Saves generated equipment models through the model asset service, resolved lazily. */
  modelGenerator(projectId: string): AgentToolContext['generateModel'] {
    const moduleRef = this.moduleRef;
    if (!moduleRef) return undefined;
    return async (name, glb) => {
      const [
        { ModelAssetsService },
        { storeGeneratedModel },
        { PrismaService },
      ] = await Promise.all([
        import('../hmi/model-assets.service'),
        import('../hmi/equipment/store-generated'),
        import('../../database/prisma.service'),
      ]);
      return storeGeneratedModel(
        moduleRef.get(ModelAssetsService, { strict: false }),
        moduleRef.get(PrismaService, { strict: false }),
        projectId,
        name,
        glb,
      );
    };
  }

  browser(projectId: string): AgentToolContext['browse'] {
    const moduleRef = this.moduleRef;
    if (!moduleRef) return undefined;
    return async (datasourceId, nodeId) => {
      const { DatasourcesService } =
        await import('../datasources/datasources.service');
      const service = moduleRef.get(DatasourcesService, { strict: false });
      const result = await service.browse(projectId, datasourceId, nodeId);
      return { nodes: result.nodes as BrowsedNode[] };
    };
  }

  /** Project localization, resolved lazily (the projects module imports this one). */
  async localization() {
    if (!this.moduleRef) return undefined;
    const { ProjectLocalizationService } =
      await import('../projects/project-localization.service');
    return this.moduleRef.get(ProjectLocalizationService, { strict: false });
  }

  /** AI translation of glossary texts for the `translate_screen` tool. */
  translator(projectId: string): AgentTranslator | undefined {
    if (!this.moduleRef) return undefined;
    return async (items, locale) => {
      const service = await this.localization();
      if (!service) return new Map();
      const result = await service.translateGlossary(projectId, {
        items,
        targetLocales: [locale],
      });
      return new Map(
        result.items.flatMap((item) =>
          item.texts[locale] ? [[item.key, item.texts[locale]] as const] : [],
        ),
      );
    };
  }
}
