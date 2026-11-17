import { withoutRuntimeAuth } from '../../hmi-core/runtime-retired';
import { randomUUID } from 'node:crypto';
import { isUuid, type DocNode, type ScreenDocument } from '../../hmi-core';
import { packageError } from './package-zip';
import type {
  PackageAsset,
  PackageCodeAsset,
  PackageComponent,
  PackageEventHandler,
  PackageGlossaryTerm,
  PackageScreen,
  PackageTag,
  PackageTranslation,
  ProjectPackage,
} from './package.types';

/** Shown to the importer; `code` + `params` are translated by the client, `message` is the English fallback. */
export interface ImportWarning {
  code:
    | 'CUSTOM_CODE_ID'
    | 'CUSTOM_CODE_URL'
    | 'DATASOURCE_UNMAPPED'
    | 'TRANSLATIONS_SKIPPED'
    | 'DOCUMENT_WARNINGS';
  message: string;
  params: Record<string, string | number>;
}

export interface RemapOptions {
  /** Source connection id -> target connection id, or null to leave its tags unconfigured. */
  datasources: Map<string, string | null>;
  /** Source `/uploads/...` URL -> URL of the copy in the new project. */
  urls: Map<string, string>;
  newId?: () => string;
  /** New ids chosen by the caller (e.g. assets, whose files are written first). */
  presetIds?: Map<string, string>;
}

export interface RemappedProject {
  ids: Map<string, string>;
  defaultScreenId: string;
  screens: PackageScreen[];
  documents: Record<string, ScreenDocument>;
  components: PackageComponent[];
  codeAssets: PackageCodeAsset[];
  eventHandlers: PackageEventHandler[];
  translations: PackageTranslation[];
  glossary: PackageGlossaryTerm[];
  /** Tags whose connection is mapped, with the target connection. */
  tags: PackageTag[];
  assets: PackageAsset[];
  warnings: ImportWarning[];
}

const UUID_IN_TEXT_RE =
  /[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi;
const ASSET_REF_RE =
  /asset:([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})/gi;
/** Free-form code: never rewritten, only scanned for source ids and URLs. */
// DATA_TABLE SQL is user text too: never rewritten.
const CODE_TEXT_KEYS = new Set(['htmlSource', 'dataQuery']);

/**
 * Gives every entity of a package a new id and rewrites the references in the
 * structured data (documents, component sources, screen config): node ids and
 * children, component refs, tag bindings and write actions, navigation and
 * popup targets, code asset refs, `asset:<id>` refs, upload URLs,
 * ids and translations. Custom code is not changed; ids or URLs of the source
 * system found in it are reported as warnings.
 */
export function remapProjectPackage(
  pkg: ProjectPackage,
  options: RemapOptions,
): RemappedProject {
  const newId = options.newId ?? randomUUID;
  pkg = withoutRuntimeAuth(pkg);
  const ids = new Map<string, string>();
  const kinds = new Map<string, string>();
  const register = (id: string, kind: string) => {
    const key = id.toLowerCase();
    const known = kinds.get(key);
    if (known && known !== kind)
      throw packageError(
        `Id ${key} is used by a ${known} and a ${kind}`,
        'PACKAGE_INVALID_DATA',
      );
    if (known)
      throw packageError(`Duplicate ${kind} id ${key}`, 'PACKAGE_INVALID_DATA');
    kinds.set(key, kind);
    ids.set(key, options.presetIds?.get(key) ?? newId());
  };
  pkg.screens.forEach((screen) => register(screen.id, 'screen'));
  for (const document of Object.values(pkg.documents)) {
    for (const id of Object.keys(document.nodes))
      if (isUuid(id)) register(id, 'node');
  }
  // Widget action and binding rows keep their document ids: the copy needs ids of its own.
  for (const id of widgetRowIdsOf(pkg.documents))
    if (!kinds.has(id.toLowerCase())) register(id, 'widget row');
  pkg.components.forEach((component) => register(component.id, 'component'));
  // Unmapped tags get fresh ids too: their bindings must never point at a tag of another project.
  pkg.tags.forEach((tag) => register(tag.id, 'tag'));
  pkg.codeAssets.forEach((asset) => register(asset.id, 'code asset'));
  (pkg.eventHandlers ?? []).forEach((handler) =>
    register(handler.id, 'event handler'),
  );
  pkg.assets.forEach((asset) => register(asset.id, 'asset'));

  const mapId = (id: string) => ids.get(id.toLowerCase()) ?? id;
  const urlEntries = [...options.urls.entries()].sort(
    (a, b) => b[0].length - a[0].length,
  );
  const remapString = (value: string): string => {
    const exact = ids.get(value.toLowerCase());
    if (exact && isUuid(value)) return exact;
    let output = value.replace(ASSET_REF_RE, (match: string, id: string) => {
      const mapped = ids.get(id.toLowerCase());
      return mapped && kinds.get(id.toLowerCase()) === 'asset'
        ? `asset:${mapped}`
        : match;
    });
    if (output.includes('/uploads/'))
      for (const [from, to] of urlEntries)
        if (output.includes(from)) output = output.split(from).join(to);
    return output;
  };
  // TAG_TABLE connection filters: a mapped connection becomes its target, an
  // unmapped or unknown one becomes '' (all connections of the project).
  const datasourceTargets = new Map(
    [...options.datasources].map(([source, target]) => [
      source.toLowerCase(),
      target,
    ]),
  );
  const walk = (value: unknown, key?: string, depth = 0): unknown => {
    if (depth > 60)
      throw packageError('Data is nested too deeply', 'PACKAGE_INVALID_DATA');
    if (key === 'tagDatasourceId' && typeof value === 'string' && value)
      return datasourceTargets.get(value.toLowerCase()) ?? '';
    // Database connections (and their credentials) are not in packages: a
    // DATA_TABLE loses its connection and must be pointed at one of the target.
    if (key === 'dataConnectionId' && typeof value === 'string') return '';
    // Parameterized popup tag maps (by tag id) and action orders (by action id): keys are remapped too.
    if (
      (key === 'tagMap' || key === 'actionOrder') &&
      value &&
      typeof value === 'object' &&
      !Array.isArray(value)
    )
      return Object.fromEntries(
        Object.entries(value).map(([from, to]) => [
          remapString(from),
          typeof to === 'string' ? remapString(to) : to,
        ]),
      );
    if (typeof value === 'string')
      return key && CODE_TEXT_KEYS.has(key) ? value : remapString(value);
    if (Array.isArray(value))
      return value.map((item) => walk(item, undefined, depth + 1));
    if (value && typeof value === 'object')
      return Object.fromEntries(
        Object.entries(value).map(([entryKey, item]) => [
          entryKey,
          walk(item, entryKey, depth + 1),
        ]),
      );
    return value;
  };
  const remapDocument = (document: ScreenDocument): ScreenDocument => {
    const nodes: Record<string, DocNode> = {};
    for (const [id, node] of Object.entries(document.nodes)) {
      const mapped = walk(node) as DocNode;
      nodes[mapId(id)] = { ...mapped, id: mapId(node.id ?? id) };
    }
    return { ...document, rootId: mapId(document.rootId), nodes };
  };

  // Ids and URLs of the source system inside custom code cannot be rewritten safely.
  const warnings: ImportWarning[] = [];
  const scanCode = (name: string, text: string) => {
    const found = [
      ...new Set(
        [...text.matchAll(UUID_IN_TEXT_RE)]
          .map((match) => match[0].toLowerCase())
          .filter((id) => kinds.has(id)),
      ),
    ];
    if (found.length)
      warnings.push({
        code: 'CUSTOM_CODE_ID',
        message: `Custom code "${name}" contains ids of the source project (${found.slice(0, 3).join(', ')}); they were not changed`,
        params: {
          name,
          ids: found.slice(0, 3).join(', '),
          count: found.length,
        },
      });
    const urls = urlEntries
      .map(([from]) => from)
      .filter((url) => text.includes(url));
    if (urls.length)
      warnings.push({
        code: 'CUSTOM_CODE_URL',
        message: `Custom code "${name}" uses files of the source server (${urls.slice(0, 2).join(', ')}); they were not changed`,
        params: { name, urls: urls.slice(0, 2).join(', '), count: urls.length },
      });
  };
  pkg.codeAssets.forEach((asset) => scanCode(asset.name, asset.source));
  for (const [screenId, document] of Object.entries(pkg.documents)) {
    const screenName =
      pkg.screens.find((screen) => screen.id === screenId)?.name ?? screenId;
    for (const node of Object.values(document.nodes)) {
      const html = node.props?.htmlSource;
      if (typeof html === 'string' && html)
        scanCode(`${screenName} / ${node.name}`, html);
    }
  }

  const documents: Record<string, ScreenDocument> = {};
  for (const [screenId, document] of Object.entries(pkg.documents))
    documents[mapId(screenId)] = remapDocument(document);
  const nodeIds = new Set(
    Object.values(documents).flatMap((document) => Object.keys(document.nodes)),
  );

  const translations: PackageTranslation[] = [];
  let skipped = 0;
  for (const translation of pkg.translations) {
    const widgetId = mapId(translation.widgetId);
    if (nodeIds.has(widgetId)) translations.push({ ...translation, widgetId });
    else skipped += 1;
  }
  if (skipped)
    warnings.push({
      code: 'TRANSLATIONS_SKIPPED',
      message: `${skipped} translations refer to widgets that are not in the package`,
      params: { count: skipped },
    });

  const tags: PackageTag[] = [];
  for (const datasource of pkg.datasources) {
    const datasourceTags = pkg.tags.filter(
      (tag) => tag.datasourceId === datasource.id,
    );
    const target = options.datasources.get(datasource.id);
    if (target)
      tags.push(
        ...datasourceTags.map((tag) => ({
          ...tag,
          id: mapId(tag.id),
          datasourceId: target,
          config: walk(tag.config),
        })),
      );
    else if (datasourceTags.length)
      warnings.push({
        code: 'DATASOURCE_UNMAPPED',
        message: `Connection "${datasource.name}" was not mapped: its ${datasourceTags.length} tags were not created and their bindings stay unresolved`,
        params: { name: datasource.name, count: datasourceTags.length },
      });
  }

  return {
    ids,
    defaultScreenId: mapId(pkg.project.defaultScreenId),
    screens: pkg.screens.map((screen) => ({
      ...screen,
      id: mapId(screen.id),
      config: walk(screen.config),
    })),
    documents,
    components: pkg.components.map((component) => ({
      ...component,
      id: mapId(component.id),
      versions: component.versions.map((version) => ({
        ...version,
        source: walk(version.source),
      })),
    })),
    codeAssets: pkg.codeAssets.map((asset) => ({
      ...asset,
      id: mapId(asset.id),
    })),
    // Targets (screens, popups, tags) and config ids (script, tags) follow the new ids.
    eventHandlers: (pkg.eventHandlers ?? []).map((handler) => ({
      ...handler,
      id: mapId(handler.id),
      screenId: handler.screenId ? mapId(handler.screenId) : null,
      target: handler.target ? (walk(handler.target) as string) : null,
      config: walk(handler.config),
    })),
    translations,
    // Project-wide terms: nothing to remap.
    glossary: pkg.glossary ?? [],
    tags,
    assets: pkg.assets.map((asset) => ({
      ...asset,
      id: mapId(asset.id),
      url: options.urls.get(asset.url) ?? asset.url,
    })),
    warnings,
  };
}

/**
 * Ids of the widget action and binding rows a document projects: click
 * actions, `meta.legacyActions`, `meta.bindingIds` and `meta.legacyBindings`.
 */
function widgetRowIdsOf(documents: ProjectPackage['documents']): string[] {
  const ids: string[] = [];
  const add = (id: unknown) => {
    if (typeof id === 'string' && isUuid(id)) ids.push(id);
  };
  const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
  for (const document of Object.values(documents))
    for (const node of Object.values(document.nodes)) {
      const meta = node.meta ?? {};
      for (const row of [
        ...(node.actions ?? []),
        ...list(meta.legacyActions),
        ...list(meta.legacyBindings),
      ])
        add((row as { id?: unknown } | null)?.id);
      const bindingIds = meta.bindingIds;
      if (bindingIds && typeof bindingIds === 'object')
        Object.values(bindingIds as Record<string, unknown>).forEach(add);
    }
  return ids;
}
