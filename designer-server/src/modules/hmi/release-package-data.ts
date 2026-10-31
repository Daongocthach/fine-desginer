import { Prisma } from '@prisma/client';
import { redactDatasourceConfig } from '../../common/security/datasource-config';
import {
  collectReferences,
  convertLegacyScreen,
  type LegacyWidget,
  type ScreenDocument,
} from '../../hmi-core';

type Db =
  | Prisma.TransactionClient
  | Pick<
      Prisma.TransactionClient,
      | 'project'
      | 'tag'
      | 'datasource'
      | 'projectRuntimeRole'
      | 'projectAsset'
      | 'screen'
    >;

/**
 * Design data of a release that the runtime never needs but a package needs to
 * be imported again: tags (live configuration at publish time), the names of
 * their connections, runtime roles and asset metadata. No credentials, accounts,
 * members or operational history.
 */
export interface ReleasePackageData {
  version: 1;
  capturedAt: string;
  project: {
    code: string;
    description: string | null;
    runtime: {
      authMode: string;
      allowRegister: boolean;
      defaultRoleId: string | null;
      loginScreenId?: string | null;
    };
  };
  screens: Record<string, { description: string | null }>;
  tags: Array<{
    id: string;
    datasourceId: string;
    externalId: string;
    name: string;
    address: string;
    dataType: string;
    access: string;
    unit: string | null;
    config: unknown;
  }>;
  /** Connections of the exported tags: identification only, never their configuration. */
  datasources: Array<{
    id: string;
    name: string;
    type: string;
    externalId: string;
  }>;
  runtimeRoles: Array<{
    id: string;
    code: string;
    name: string;
    description: string | null;
    permissions: string[];
    startupScreenId: string | null;
    sortOrder: number;
  }>;
  assets: Array<{
    id: string;
    name: string;
    kind: string;
    url: string;
    mimeType: string;
    size: number;
    width: number | null;
    height: number | null;
  }>;
}

interface SnapshotLike {
  format?: number;
  screens?: Array<{
    id: string;
    width?: number;
    height?: number;
    background?: string | null;
  }>;
  documents?: Record<string, ScreenDocument>;
  widgetsByScreen?: Record<string, unknown[]>;
  assets?: Record<string, string>;
}

/**
 * Screen documents of a release. Format 2 stores them; format 1 (legacy widget
 * rows) is converted the same way the designer converts never-saved screens.
 */
export function releaseDocuments(
  snapshotValue: unknown,
): Record<string, ScreenDocument> {
  const snapshot = (snapshotValue ?? {}) as SnapshotLike;
  if (snapshot.format === 2 && snapshot.documents) return snapshot.documents;
  const documents: Record<string, ScreenDocument> = {};
  for (const screen of snapshot.screens ?? []) {
    const widgets = (snapshot.widgetsByScreen?.[screen.id] ??
      []) as LegacyWidget[];
    documents[screen.id] = convertLegacyScreen(
      {
        id: screen.id,
        width: screen.width ?? 1920,
        height: screen.height ?? 1080,
        background: screen.background ?? undefined,
      },
      widgets,
    ).document;
  }
  return documents;
}

/** Tag and asset ids the release uses. */
export function releaseReferences(snapshotValue: unknown) {
  const snapshot = (snapshotValue ?? {}) as SnapshotLike;
  const tagIds = new Set<string>();
  const assetIds = new Set<string>(Object.keys(snapshot.assets ?? {}));
  for (const document of Object.values(releaseDocuments(snapshot))) {
    const references = collectReferences(document.nodes ?? {});
    references.tagIds.forEach((id) => tagIds.add(id));
    references.assetIds.forEach((id) => assetIds.add(id));
  }
  return { tagIds: [...tagIds].sort(), assetIds: [...assetIds].sort() };
}

/** Reads the package data of a release from the project tables (inside the publish transaction when possible). */
export async function collectPackageData(
  db: Db,
  projectId: string,
  snapshot: unknown,
): Promise<ReleasePackageData> {
  const { tagIds, assetIds } = releaseReferences(snapshot);
  const [project, screens, tags, roles, assets] = await Promise.all([
    db.project.findUniqueOrThrow({
      where: { id: projectId },
      select: {
        code: true,
        description: true,
        runtimeAuthMode: true,
        runtimeAllowRegister: true,
        runtimeDefaultRoleId: true,
        runtimeLoginScreenId: true,
      },
    }),
    db.screen.findMany({
      where: { projectId },
      select: { id: true, description: true },
    }),
    tagIds.length
      ? db.tag.findMany({
          where: { projectId, id: { in: tagIds } },
          orderBy: { name: 'asc' },
        })
      : Promise.resolve([]),
    db.projectRuntimeRole.findMany({
      where: { projectId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    }),
    assetIds.length
      ? db.projectAsset.findMany({
          where: { projectId, id: { in: assetIds } },
          orderBy: { createdAt: 'asc' },
        })
      : Promise.resolve([]),
  ]);
  const datasourceIds = [...new Set(tags.map((tag) => tag.datasourceId))];
  const datasources = datasourceIds.length
    ? await db.datasource.findMany({
        where: { projectId, id: { in: datasourceIds } },
        select: { id: true, name: true, type: true, externalId: true },
        orderBy: { name: 'asc' },
      })
    : [];
  return {
    version: 1,
    capturedAt: new Date().toISOString(),
    project: {
      code: project.code,
      description: project.description,
      runtime: {
        authMode: project.runtimeAuthMode,
        allowRegister: project.runtimeAllowRegister,
        defaultRoleId: project.runtimeDefaultRoleId,
        loginScreenId: project.runtimeLoginScreenId,
      },
    },
    screens: Object.fromEntries(
      screens.map((screen) => [screen.id, { description: screen.description }]),
    ),
    tags: tags.map((tag) => ({
      id: tag.id,
      datasourceId: tag.datasourceId,
      externalId: tag.externalId,
      name: tag.name,
      address: tag.address,
      dataType: tag.dataType,
      access: tag.access,
      unit: tag.unit,
      // Tag config holds node addressing; strip anything that looks like a credential.
      config: redactDatasourceConfig(tag.config),
    })),
    datasources,
    runtimeRoles: roles.map((role) => ({
      id: role.id,
      code: role.code,
      name: role.name,
      description: role.description,
      permissions: role.permissions,
      startupScreenId: role.startupScreenId,
      sortOrder: role.sortOrder,
    })),
    assets: assets.map((asset) => ({
      id: asset.id,
      name: asset.name,
      kind: asset.kind,
      url: asset.url,
      mimeType: asset.mimeType,
      size: asset.size,
      width: asset.width,
      height: asset.height,
    })),
  };
}
