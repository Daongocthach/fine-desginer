import { withoutRuntimeAuth } from '../../hmi-core/runtime-retired';
import {
  normalizeHmiTheme,
  normalizeWidgetStyles,
} from '../projects/project-design';
import { extname } from 'node:path';
import { isUuid, type ScreenDocument } from '../../hmi-core';
import {
  releaseDocuments,
  type ReleasePackageData,
} from '../hmi/release-package-data';
import type {
  PackageAsset,
  PackageComponent,
  PackageMedia,
  PackageProject,
  PackageScreen,
  ProjectPackage,
} from './package.types';

const UPLOAD_URL_RE = /\/uploads\/[A-Za-z0-9._\-/]+/g;

export interface PublicationForPackage {
  id: string;
  projectId: string;
  snapshot: unknown;
}

interface SnapshotShape {
  project?: {
    name?: string;
    screenWidth?: number;
    screenHeight?: number;
    screenTheme?: string;
    screenBackground?: string | null;
    runtimeFaviconUrl?: string | null;
    hmiTheme?: unknown;
    widgetStyles?: unknown[];
    defaultScreenId?: string;
  };
  screens?: Array<{
    id: string;
    name: string;
    type?: string;
    isStartup?: boolean;
    width: number;
    height: number;
    background?: string | null;
    config?: unknown;
  }>;
  documents?: Record<string, ScreenDocument>;
  widgetsByScreen?: Record<string, unknown[]>;
  components?: Record<
    string,
    {
      definitionId: string;
      version: number;
      key: string;
      name: string;
      category: string;
      description?: string;
      source: { kind?: string };
    }
  >;
  assets?: Record<string, string>;
  languages?: Array<{
    locale: string;
    displayName: string;
    isDefault: boolean;
  }>;
  translations?: Array<{
    widgetId: string;
    property: string;
    locale: string;
    value: string;
    status: string;
    sourceValue?: string | null;
  }>;
  glossary?: Array<{ key: string; texts: Record<string, string> }>;
  codeAssets?: Array<{
    id: string;
    kind: string;
    name: string;
    source: string;
  }>;
  eventHandlers?: Array<{
    id: string;
    screenId: string | null;
    event: string;
    action: string;
    target: string | null;
    config: unknown;
    sortOrder?: number;
  }>;
}

function collectUploadUrls(value: unknown, into: Set<string>, depth = 0) {
  if (depth > 40) return;
  if (typeof value === 'string') {
    for (const match of value.matchAll(UPLOAD_URL_RE)) into.add(match[0]);
  } else if (Array.isArray(value))
    value.forEach((item) => collectUploadUrls(item, into, depth + 1));
  else if (value && typeof value === 'object')
    Object.values(value).forEach((item) =>
      collectUploadUrls(item, into, depth + 1),
    );
}

/**
 * `/uploads/...` URLs the runtime of a release may load: asset files of the
 * release, the runtime favicon plus any upload path written in screens and widgets. Code assets
 * are not scanned (their source is not rewritten).
 */
export function releaseMediaUrls(snapshotValue: unknown): string[] {
  const snapshot = (snapshotValue ?? {}) as SnapshotShape;
  const urls = new Set<string>(
    Object.values(snapshot.assets ?? {}).filter(
      (url) => typeof url === 'string',
    ),
  );
  collectUploadUrls(snapshot.project?.runtimeFaviconUrl, urls);
  collectUploadUrls(snapshot.screens, urls);
  collectUploadUrls(snapshot.documents, urls);
  collectUploadUrls(snapshot.widgetsByScreen, urls);
  return [...urls].sort();
}

function safeExtension(url: string) {
  const extension = extname(url).toLowerCase();
  return /^\.[a-z0-9]{1,8}$/.test(extension) ? extension : '';
}

/**
 * Data of `project/` for a release: design data from the immutable snapshot
 * and package data captured at publish time. Returns the JSON documents and
 * the upload URLs to copy as files.
 */
export function buildProjectPackage(
  publication: PublicationForPackage,
  project: {
    code: string;
    name: string;
    screenWidth: number;
    screenHeight: number;
  },
  packageData: ReleasePackageData,
): { data: ProjectPackage; files: Array<{ url: string; file: string }> } {
  const snapshot = withoutRuntimeAuth(
    publication.snapshot ?? {},
  ) as SnapshotShape;
  const languageLocales = new Set(
    (snapshot.languages ?? []).map((language) => language.locale),
  );
  const documents = releaseDocuments(snapshot);
  const screens: PackageScreen[] = (snapshot.screens ?? []).map((screen) => ({
    id: screen.id,
    name: screen.name,
    description: packageData.screens[screen.id]?.description ?? null,
    type: screen.type ?? 'PAGE',
    width: screen.width,
    height: screen.height,
    isStartup: Boolean(screen.isStartup),
    background: screen.background ?? null,
    config: screen.config ?? {},
  }));
  const startup = screens.find((screen) => screen.isStartup) ?? screens[0];
  const packageProject: PackageProject = {
    name: snapshot.project?.name ?? project.name,
    code: packageData.project.code ?? project.code,
    description: packageData.project.description,
    screenWidth: snapshot.project?.screenWidth ?? project.screenWidth,
    screenHeight: snapshot.project?.screenHeight ?? project.screenHeight,
    // Releases published before the project screen theme have neither: light, no background.
    screenTheme: snapshot.project?.screenTheme === 'dark' ? 'dark' : 'light',
    screenBackground: snapshot.project?.screenBackground ?? null,
    hmiTheme: normalizeHmiTheme(snapshot.project?.hmiTheme),
    widgetStyles: normalizeWidgetStyles(snapshot.project?.widgetStyles),
    defaultScreenId: snapshot.project?.defaultScreenId ?? startup?.id ?? '',
  };

  // Project components only (built-ins exist in every system), grouped by definition.
  const components = new Map<string, PackageComponent>();
  for (const record of Object.values(snapshot.components ?? {})) {
    if (!isUuid(record.definitionId)) continue;
    const entry = components.get(record.definitionId) ?? {
      id: record.definitionId,
      key: record.key,
      kind: record.source?.kind ?? 'template',
      name: record.name,
      category: record.category,
      description: record.description ?? null,
      versions: [],
    };
    if (!entry.versions.some((version) => version.version === record.version))
      entry.versions.push({ version: record.version, source: record.source });
    components.set(record.definitionId, entry);
  }
  for (const entry of components.values())
    entry.versions.sort((a, b) => a.version - b.version);

  const files: Array<{ url: string; file: string }> = [];
  const assets: PackageAsset[] = packageData.assets.map((asset) => {
    const file = `project/assets/${asset.id}${safeExtension(asset.url)}`;
    files.push({ url: asset.url, file });
    return { ...asset, file };
  });
  const assetUrls = new Set(assets.map((asset) => asset.url));
  const media: PackageMedia[] = releaseMediaUrls(snapshot)
    .filter((url) => !assetUrls.has(url))
    .map((url, index) => {
      const file = `project/media/${String(index + 1).padStart(4, '0')}${safeExtension(url)}`;
      files.push({ url, file });
      return { url, file };
    });

  return {
    data: {
      project: packageProject,
      screens,
      documents,
      components: [...components.values()].sort((a, b) =>
        a.key.localeCompare(b.key),
      ),
      codeAssets: (snapshot.codeAssets ?? []).map((asset) => ({
        id: asset.id,
        kind: asset.kind,
        name: asset.name,
        source: asset.source,
      })),
      eventHandlers: (snapshot.eventHandlers ?? []).map((handler) => ({
        id: handler.id,
        screenId: handler.screenId ?? null,
        event: handler.event,
        action: handler.action,
        target: handler.target ?? null,
        config: handler.config ?? {},
        sortOrder: handler.sortOrder ?? 0,
      })),
      languages: (snapshot.languages ?? []).map((language) => ({
        locale: language.locale,
        displayName: language.displayName,
        isDefault: language.isDefault,
      })),
      translations: (snapshot.translations ?? []).map((translation) => ({
        widgetId: translation.widgetId,
        property: translation.property,
        locale: translation.locale,
        value: translation.value,
        status: translation.status,
        sourceValue: translation.sourceValue ?? null,
      })),
      // Texts of locales that are no longer project languages are not exported.
      glossary: (snapshot.glossary ?? []).map((term) => ({
        key: term.key,
        texts: Object.fromEntries(
          Object.entries(term.texts).filter(([locale]) =>
            languageLocales.has(locale),
          ),
        ),
      })),
      tags: packageData.tags,
      datasources: packageData.datasources,
      assets,
      media,
    },
    files,
  };
}
