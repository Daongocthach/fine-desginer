/** Rows written by ProjectImportService.commit inside its transaction. */
import { Prisma, ProjectStatus, TranslationStatus } from '@prisma/client';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import type { CommitProjectImportDto } from './dto/project-import.dto';
import type { ImportedConnection } from './project-import-plan';
import type { remapProjectPackage } from './project-import-remap';
import type { ProjectPackage } from './package.types';
import type { ImportWarning } from './project-import-remap';
import { checksum } from '../hmi/hmi-errors';
import { meshFormatOf, MESH_FORMATS } from '../hmi/model-files';
import { DEFAULT_RUNTIME_ROLES } from '../runtime/runtime.constants';
import { packageError } from './package-zip';

/** What the import writes: the remapped package and the files already stored. */
export interface ImportWriteContext {
  projectId: string;
  name: string;
  dto: CommitProjectImportDto;
  user: AuthUser;
  data: ProjectPackage;
  remapped: ReturnType<typeof remapProjectPackage>;
  created: ImportedConnection[];
  sizes: Map<string, { size: number; width?: number; height?: number }>;
  warnings: ImportWarning[];
}

/** Project, owner membership, languages, runtime roles, code assets and components. */
export async function writeImportedProject(
  tx: Prisma.TransactionClient,
  ctx: ImportWriteContext,
) {
  const { projectId, name, dto, user, data, remapped } = ctx;
  await tx.project.create({
    data: {
      id: projectId,
      name,
      ...(dto.code?.trim() ? { code: dto.code.trim().toUpperCase() } : {}),
      description: data.project.description,
      ownerId: user.id,
      status: ProjectStatus.STOPPED,
      screenWidth: data.project.screenWidth,
      screenHeight: data.project.screenHeight,
      screenTheme: data.project.screenTheme ?? 'light',
      screenBackground: data.project.screenBackground?.trim() || null,
      // Runtime accounts are never imported: no registration until an admin changes it.
      runtimeAuthMode: 'PROJECT',
      runtimeAllowRegister: false,
    },
  });
  await tx.projectMember.create({
    data: { projectId, userId: user.id, permission: 'ADMIN' },
  });
  const languages = data.languages.length
    ? data.languages
    : [{ locale: 'vi', displayName: 'Tiếng Việt', isDefault: true }];
  const hasDefault = languages.some((language) => language.isDefault);
  await tx.projectLanguage.createMany({
    data: languages.map((language, index) => ({
      projectId,
      locale: language.locale,
      displayName: language.displayName,
      isDefault: hasDefault ? language.isDefault : index === 0,
    })),
  });
  if (remapped.runtimeRoles.length) {
    await tx.projectRuntimeRole.createMany({
      data: remapped.runtimeRoles.map((role) => ({
        id: role.id,
        projectId,
        code: role.code,
        name: role.name,
        description: role.description,
        permissions: role.permissions,
        isSystem: DEFAULT_RUNTIME_ROLES.some((item) => item.code === role.code),
        sortOrder: role.sortOrder,
      })),
    });
    if (remapped.defaultRoleId)
      await tx.project.update({
        where: { id: projectId },
        data: { runtimeDefaultRoleId: remapped.defaultRoleId },
      });
  } else {
    await tx.projectRuntimeRole.createMany({
      data: DEFAULT_RUNTIME_ROLES.map((role) => ({
        projectId,
        ...role,
      })),
    });
  }
  if (remapped.codeAssets.length)
    await tx.projectCodeAsset.createMany({
      data: remapped.codeAssets.map((asset) => ({
        id: asset.id,
        projectId,
        kind: asset.kind,
        name: asset.name,
        source: asset.source,
      })),
    });
  const publishedAt = new Date();
  for (const component of remapped.components) {
    if (component.kind !== 'template' && component.kind !== 'composite')
      throw packageError(
        `Component "${component.name}" has an unsupported kind ${component.kind}`,
        'PACKAGE_INVALID_DATA',
      );
    await tx.componentDefinition.create({
      data: {
        id: component.id,
        projectId,
        key: component.key,
        kind: component.kind,
        name: component.name,
        category: component.category,
        description: component.description,
        origin: 'USER',
        createdById: user.id,
        versions: {
          // Releases only contain published versions; they stay immutable.
          create: component.versions.map((version) => ({
            version: version.version,
            status: 'PUBLISHED',
            source: version.source as Prisma.InputJsonValue,
            checksum: checksum(version.source),
            createdById: user.id,
            publishedAt,
            publishedById: user.id,
          })),
        },
      },
    });
  }
}

/** Connections, tags and screens, then the screens that roles and the login refer to. */
export async function writeImportedTagsAndScreens(
  tx: Prisma.TransactionClient,
  ctx: ImportWriteContext,
) {
  const { projectId, remapped, created } = ctx;
  if (created.length)
    await tx.datasource.createMany({
      data: created.map((datasource) => ({
        ...datasource,
        projectId,
        status: 'ACTIVE',
        config: {},
      })),
    });
  if (remapped.tags.length)
    await tx.tag.createMany({
      data: remapped.tags.map((tag) => ({
        id: tag.id,
        projectId,
        datasourceId: tag.datasourceId,
        externalId: tag.externalId,
        name: tag.name,
        address: tag.address,
        dataType: tag.dataType,
        access: tag.access,
        unit: tag.unit,
        config: (tag.config ?? {}) as Prisma.InputJsonValue,
      })),
    });
  await tx.screen.createMany({
    data: remapped.screens.map((screen) => ({
      id: screen.id,
      projectId,
      name: screen.name,
      description: screen.description,
      type: screen.type,
      width: screen.width,
      height: screen.height,
      isStartup: screen.id === remapped.defaultScreenId,
      background: screen.background,
      config: (screen.config ?? {}) as Prisma.InputJsonValue,
    })),
  });
  if (remapped.loginScreenId)
    await tx.project.update({
      where: { id: projectId },
      data: { runtimeLoginScreenId: remapped.loginScreenId },
    });
  // Startup screens of roles once the screens exist.
  for (const role of remapped.runtimeRoles)
    if (role.startupScreenId)
      await tx.projectRuntimeRole.update({
        where: { id: role.id },
        data: { startupScreenId: role.startupScreenId },
      });
}

/** Library assets of the files written before the transaction. */
export async function writeImportedAssets(
  tx: Prisma.TransactionClient,
  ctx: ImportWriteContext,
) {
  const { projectId, user, data, remapped, sizes } = ctx;
  if (remapped.assets.length)
    await tx.projectAsset.createMany({
      data: remapped.assets.map((asset, index) => {
        const written = sizes.get(data.assets[index].file);
        return {
          id: asset.id,
          projectId,
          name: asset.name,
          kind: asset.kind,
          url: asset.url,
          mimeType: (() => {
            const model = meshFormatOf(data.assets[index].url);
            return model ? MESH_FORMATS[model].mimeType : 'image/webp';
          })(),
          size: written?.size ?? asset.size,
          width: written?.width ?? asset.width,
          height: written?.height ?? asset.height,
          createdById: user.id,
        };
      }),
    });
}

/** Glossary and widget translations (after the documents are projected). */
export async function writeImportedTranslations(
  tx: Prisma.TransactionClient,
  ctx: ImportWriteContext,
) {
  const { projectId, remapped, warnings } = ctx;
  if (remapped.glossary.length)
    await tx.projectGlossaryTerm.createMany({
      data: remapped.glossary.map((term, sortOrder) => ({
        projectId,
        key: term.key,
        texts: term.texts as Prisma.InputJsonObject,
        sortOrder,
      })),
    });
  // Translations of the package win over the source texts the projection just wrote.
  if (remapped.translations.length) {
    const widgets = new Set(
      (
        await tx.widget.findMany({
          where: { screen: { projectId } },
          select: { id: true },
        })
      ).map((widget) => widget.id),
    );
    const rows = remapped.translations.filter((translation) =>
      widgets.has(translation.widgetId),
    );
    if (rows.length < remapped.translations.length)
      warnings.push({
        code: 'TRANSLATIONS_SKIPPED',
        message: `${remapped.translations.length - rows.length} translations refer to elements without a widget`,
        params: { count: remapped.translations.length - rows.length },
      });
    const keys = new Set(
      rows.map((row) => `${row.widgetId}|${row.property}|${row.locale}`),
    );
    const existing = await tx.widgetTranslation.findMany({
      where: { projectId },
      select: {
        id: true,
        widgetId: true,
        property: true,
        locale: true,
      },
    });
    const replaced = existing
      .filter((row) =>
        keys.has(`${row.widgetId}|${row.property}|${row.locale}`),
      )
      .map((row) => row.id);
    if (replaced.length)
      await tx.widgetTranslation.deleteMany({
        where: { id: { in: replaced } },
      });
    await tx.widgetTranslation.createMany({
      data: rows.map((row) => ({
        projectId,
        widgetId: row.widgetId,
        property: row.property,
        locale: row.locale,
        value: row.value,
        status: row.status as TranslationStatus,
        sourceValue: row.sourceValue ?? row.value,
      })),
    });
  }
}
