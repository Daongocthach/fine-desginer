import { UnprocessableEntityException } from '@nestjs/common';
import { isUuid, type ScreenDocument } from '../../hmi-core';
import {
  GLOSSARY_KEY_PATTERN,
  GLOSSARY_MAX_TERMS,
  GLOSSARY_TEXT_MAX_LENGTH,
} from '../../common/localization/widget-localization';
import { packageError, type ReadPackage } from './package-zip';
import { RUNTIME_PERMISSIONS } from '../runtime/runtime.constants';
import {
  PROJECT_FILES,
  SUPPORTED_RELEASE_FORMATS,
  type ProjectPackage,
} from './package.types';

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

function fail(file: string, message: string): never {
  throw packageError(`${file}: ${message}`, 'PACKAGE_INVALID_DATA');
}

function str(
  file: string,
  value: unknown,
  field: string,
  max: number,
  optional = false,
): string {
  if ((value === null || value === undefined) && optional) return '';
  if (typeof value !== 'string' || value.length > max)
    fail(file, `${field} must be a string of at most ${max} characters`);
  return value;
}

function nullableStr(
  file: string,
  value: unknown,
  field: string,
  max: number,
): string | null {
  if (value === null || value === undefined) return null;
  return str(file, value, field, max);
}

function uuid(file: string, value: unknown, field: string): string {
  if (!isUuid(value)) fail(file, `${field} must be a UUID`);
  return value.toLowerCase();
}

function int(
  file: string,
  value: unknown,
  field: string,
  min: number,
  max: number,
): number {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < min ||
    value > max
  )
    fail(file, `${field} must be an integer between ${min} and ${max}`);
  return value;
}

function bool(value: unknown) {
  return value === true;
}

function array(file: string, value: unknown, max: number): unknown[] {
  if (!Array.isArray(value) || value.length > max)
    fail(file, `must be a list of at most ${max} items`);
  return value;
}

function unique<T>(
  file: string,
  items: T[],
  key: (item: T) => string,
  what: string,
) {
  const seen = new Set<string>();
  for (const item of items) {
    const value = key(item);
    if (seen.has(value)) fail(file, `duplicate ${what} ${value.slice(0, 80)}`);
    seen.add(value);
  }
}

function readJson(pkg: ReadPackage, file: string): unknown {
  const buffer = pkg.json.get(file);
  if (!buffer) fail(file, 'is missing');
  try {
    return JSON.parse(buffer.toString('utf8'));
  } catch {
    fail(file, 'is not valid JSON');
  }
}

/**
 * Parses and validates `project/` of a package (types, sizes, ids, internal
 * consistency). Structural document checks run again on import through
 * DocumentsService.
 */
export function parseProjectPackage(pkg: ReadPackage): ProjectPackage {
  const releaseFormat = pkg.manifest.release?.format;
  if (!SUPPORTED_RELEASE_FORMATS.includes(releaseFormat))
    throw new UnprocessableEntityException({
      message: `Release format ${String(releaseFormat)} is not supported`,
      code: 'PACKAGE_UNSUPPORTED_VERSION',
    });

  const P = PROJECT_FILES;
  const projectRaw = readJson(pkg, P.project);
  if (!isObject(projectRaw)) fail(P.project, 'must be an object');
  const runtimeRaw = isObject(projectRaw.runtime) ? projectRaw.runtime : {};
  const project: ProjectPackage['project'] = {
    name: str(P.project, projectRaw.name, 'name', 200),
    code: str(P.project, projectRaw.code, 'code', 50, true),
    description: nullableStr(
      P.project,
      projectRaw.description,
      'description',
      10_000,
    ),
    screenWidth: int(
      P.project,
      projectRaw.screenWidth,
      'screenWidth',
      1,
      20_000,
    ),
    screenHeight: int(
      P.project,
      projectRaw.screenHeight,
      'screenHeight',
      1,
      20_000,
    ),
    defaultScreenId: uuid(
      P.project,
      projectRaw.defaultScreenId,
      'defaultScreenId',
    ),
    runtime: {
      authMode:
        typeof runtimeRaw.authMode === 'string'
          ? runtimeRaw.authMode.slice(0, 20)
          : 'PROJECT',
      allowRegister: bool(runtimeRaw.allowRegister),
      defaultRoleId: isUuid(runtimeRaw.defaultRoleId)
        ? runtimeRaw.defaultRoleId.toLowerCase()
        : null,
      loginScreenId: isUuid(runtimeRaw.loginScreenId)
        ? runtimeRaw.loginScreenId.toLowerCase()
        : null,
    },
  };

  const screens = array(P.screens, readJson(pkg, P.screens), 1000).map(
    (raw) => {
      if (!isObject(raw)) fail(P.screens, 'items must be objects');
      return {
        id: uuid(P.screens, raw.id, 'id'),
        name: str(P.screens, raw.name, 'name', 200),
        description: nullableStr(
          P.screens,
          raw.description,
          'description',
          10_000,
        ),
        type: str(P.screens, raw.type, 'type', 50),
        width: int(P.screens, raw.width, 'width', 1, 20_000),
        height: int(P.screens, raw.height, 'height', 1, 20_000),
        isStartup: bool(raw.isStartup),
        background: nullableStr(P.screens, raw.background, 'background', 100),
        config: isObject(raw.config) ? raw.config : {},
      };
    },
  );
  if (!screens.length) fail(P.screens, 'the package has no screen');
  unique(P.screens, screens, (screen) => screen.id, 'screen');
  if (!screens.some((screen) => screen.id === project.defaultScreenId))
    fail(P.project, 'defaultScreenId is not a screen of the package');

  const documentsRaw = readJson(pkg, P.documents);
  if (!isObject(documentsRaw))
    fail(P.documents, 'must be an object keyed by screen id');
  const documents: Record<string, ScreenDocument> = {};
  for (const screen of screens) {
    const document = documentsRaw[screen.id];
    if (
      !isObject(document) ||
      !isObject(document.nodes) ||
      typeof document.rootId !== 'string' ||
      !isObject(document.screen)
    )
      fail(
        P.documents,
        `document of screen ${screen.id} is missing or invalid`,
      );
    documents[screen.id] = document as unknown as ScreenDocument;
  }

  const components = array(P.components, readJson(pkg, P.components), 2000).map(
    (raw) => {
      if (!isObject(raw)) fail(P.components, 'items must be objects');
      const versions = array(P.components, raw.versions, 500).map((version) => {
        if (!isObject(version) || !isObject(version.source))
          fail(P.components, 'versions must have a source');
        return {
          version: int(P.components, version.version, 'version', 1, 1_000_000),
          source: version.source,
        };
      });
      if (!versions.length) fail(P.components, 'a component has no version');
      unique(
        P.components,
        versions,
        (version) => String(version.version),
        'version',
      );
      return {
        id: uuid(P.components, raw.id, 'id'),
        key: str(P.components, raw.key, 'key', 128),
        kind: str(P.components, raw.kind, 'kind', 20),
        name: str(P.components, raw.name, 'name', 150),
        category: str(P.components, raw.category, 'category', 50),
        description: nullableStr(
          P.components,
          raw.description,
          'description',
          10_000,
        ),
        versions,
      };
    },
  );
  unique(P.components, components, (component) => component.id, 'component');
  unique(
    P.components,
    components,
    (component) => component.key,
    'component key',
  );

  const codeAssets = array(P.codeAssets, readJson(pkg, P.codeAssets), 1000).map(
    (raw) => {
      if (!isObject(raw)) fail(P.codeAssets, 'items must be objects');
      const kind = str(P.codeAssets, raw.kind, 'kind', 10);
      if (!['HTML', 'SCRIPT'].includes(kind))
        fail(P.codeAssets, `unsupported code kind ${kind}`);
      return {
        id: uuid(P.codeAssets, raw.id, 'id'),
        kind,
        name: str(P.codeAssets, raw.name, 'name', 150),
        source: str(P.codeAssets, raw.source, 'source', 1_000_000),
      };
    },
  );
  unique(P.codeAssets, codeAssets, (asset) => asset.id, 'code asset');
  unique(P.codeAssets, codeAssets, (asset) => asset.name, 'code asset name');
  const screenIds = new Set(screens.map((screen) => screen.id));
  const eventHandlers = (
    pkg.json.has(P.eventHandlers)
      ? array(P.eventHandlers, readJson(pkg, P.eventHandlers), 5000)
      : []
  )
    .map((raw) => {
      if (!isObject(raw)) fail(P.eventHandlers, 'items must be objects');
      const screenId =
        raw.screenId === null || raw.screenId === undefined
          ? null
          : uuid(P.eventHandlers, raw.screenId, 'screenId');
      if (screenId && !screenIds.has(screenId))
        fail(P.eventHandlers, `screen ${screenId} is not in the package`);
      if (
        raw.config !== undefined &&
        raw.config !== null &&
        !isObject(raw.config)
      )
        fail(P.eventHandlers, 'config must be an object');
      return {
        id: uuid(P.eventHandlers, raw.id, 'id'),
        screenId,
        event: str(P.eventHandlers, raw.event, 'event', 50),
        action: str(P.eventHandlers, raw.action, 'action', 100),
        target: nullableStr(P.eventHandlers, raw.target, 'target', 255),
        config: (raw.config ?? {}) as unknown,
        sortOrder:
          raw.sortOrder === undefined
            ? 0
            : int(P.eventHandlers, raw.sortOrder, 'sortOrder', 0, 1000),
      };
    })
    // Project-level handlers (no screen) of older packages are retired.
    .filter((handler) => handler.screenId !== null);
  unique(
    P.eventHandlers,
    eventHandlers,
    (handler) => handler.id,
    'event handler',
  );

  const languages = array(P.languages, readJson(pkg, P.languages), 100).map(
    (raw) => {
      if (!isObject(raw)) fail(P.languages, 'items must be objects');
      const locale = str(P.languages, raw.locale, 'locale', 35);
      if (!/^[A-Za-z]{2,8}(-[A-Za-z0-9]{1,8})*$/.test(locale))
        fail(P.languages, `invalid locale ${locale}`);
      return {
        locale,
        displayName: str(P.languages, raw.displayName, 'displayName', 100),
        isDefault: bool(raw.isDefault),
      };
    },
  );
  unique(P.languages, languages, (language) => language.locale, 'locale');
  if (languages.filter((language) => language.isDefault).length > 1)
    fail(P.languages, 'more than one default language');
  const locales = new Set(languages.map((language) => language.locale));

  const translations = array(
    P.translations,
    readJson(pkg, P.translations),
    500_000,
  ).map((raw) => {
    if (!isObject(raw)) fail(P.translations, 'items must be objects');
    const locale = str(P.translations, raw.locale, 'locale', 35);
    if (!locales.has(locale))
      fail(P.translations, `locale ${locale} is not a language of the package`);
    const status = str(P.translations, raw.status, 'status', 20);
    if (!['SOURCE', 'AI', 'MANUAL', 'STALE'].includes(status))
      fail(P.translations, `invalid status ${status}`);
    return {
      widgetId: uuid(P.translations, raw.widgetId, 'widgetId'),
      property: str(P.translations, raw.property, 'property', 500),
      locale,
      value: str(P.translations, raw.value, 'value', 100_000),
      status,
      sourceValue: nullableStr(
        P.translations,
        raw.sourceValue,
        'sourceValue',
        100_000,
      ),
    };
  });

  // Optional: packages built before the glossary have no file. Texts of locales
  // that are not languages of the package are dropped.
  const glossary = (
    pkg.json.has(P.glossary)
      ? array(P.glossary, readJson(pkg, P.glossary), GLOSSARY_MAX_TERMS)
      : []
  ).map((raw) => {
    if (!isObject(raw)) fail(P.glossary, 'items must be objects');
    const key = str(P.glossary, raw.key, 'key', 100);
    if (!GLOSSARY_KEY_PATTERN.test(key))
      fail(P.glossary, `invalid glossary key ${key}`);
    if (!isObject(raw.texts)) fail(P.glossary, 'texts must be an object');
    const texts: Record<string, string> = {};
    for (const [locale, value] of Object.entries(raw.texts)) {
      if (!locales.has(locale)) continue;
      if (typeof value !== 'string' || value.length > GLOSSARY_TEXT_MAX_LENGTH)
        fail(P.glossary, `invalid glossary text for ${key}`);
      texts[locale] = value;
    }
    return { key, texts };
  });
  unique(P.glossary, glossary, (term) => term.key, 'glossary key');

  const datasources = array(
    P.datasources,
    readJson(pkg, P.datasources),
    1000,
  ).map((raw) => {
    if (!isObject(raw)) fail(P.datasources, 'items must be objects');
    return {
      id: uuid(P.datasources, raw.id, 'id'),
      name: str(P.datasources, raw.name, 'name', 200),
      type: str(P.datasources, raw.type, 'type', 50),
      externalId: str(P.datasources, raw.externalId, 'externalId', 255, true),
    };
  });
  unique(
    P.datasources,
    datasources,
    (datasource) => datasource.id,
    'connection',
  );
  const datasourceIds = new Set(datasources.map((datasource) => datasource.id));

  const tags = array(P.tags, readJson(pkg, P.tags), 200_000).map((raw) => {
    if (!isObject(raw)) fail(P.tags, 'items must be objects');
    const datasourceId = uuid(P.tags, raw.datasourceId, 'datasourceId');
    if (!datasourceIds.has(datasourceId))
      fail(
        P.tags,
        `connection ${datasourceId} is not listed in datasources.json`,
      );
    return {
      id: uuid(P.tags, raw.id, 'id'),
      datasourceId,
      externalId: str(P.tags, raw.externalId, 'externalId', 512),
      name: str(P.tags, raw.name, 'name', 200),
      address: str(P.tags, raw.address, 'address', 512),
      dataType: str(P.tags, raw.dataType, 'dataType', 50),
      access: str(P.tags, raw.access, 'access', 50),
      unit: nullableStr(P.tags, raw.unit, 'unit', 50),
      config: isObject(raw.config) ? raw.config : {},
    };
  });
  unique(P.tags, tags, (tag) => tag.id, 'tag');
  unique(
    P.tags,
    tags,
    (tag) => `${tag.datasourceId}/${tag.externalId}`,
    'tag address',
  );

  const runtimeRoles = array(
    P.runtimeRoles,
    readJson(pkg, P.runtimeRoles),
    200,
  ).map((raw) => {
    if (!isObject(raw)) fail(P.runtimeRoles, 'items must be objects');
    return {
      id: uuid(P.runtimeRoles, raw.id, 'id'),
      code: str(P.runtimeRoles, raw.code, 'code', 50),
      name: str(P.runtimeRoles, raw.name, 'name', 100),
      description: nullableStr(
        P.runtimeRoles,
        raw.description,
        'description',
        500,
      ),
      permissions: Array.isArray(raw.permissions)
        ? RUNTIME_PERMISSIONS.filter((code) =>
            (raw.permissions as unknown[]).includes(code),
          )
        : bool(raw.canWrite)
          ? ['tags.write', 'alarms.ack']
          : [],
      startupScreenId: isUuid(raw.startupScreenId)
        ? raw.startupScreenId.toLowerCase()
        : null,
      sortOrder: int(
        P.runtimeRoles,
        raw.sortOrder ?? 0,
        'sortOrder',
        -1_000_000,
        1_000_000,
      ),
    };
  });
  unique(P.runtimeRoles, runtimeRoles, (role) => role.id, 'runtime role');
  unique(
    P.runtimeRoles,
    runtimeRoles,
    (role) => role.code,
    'runtime role code',
  );

  const fileOf = (file: string, value: unknown, prefix: string) => {
    const path = str(file, value, 'file', 400);
    if (!path.startsWith(prefix) || !pkg.files.has(path))
      fail(file, `file ${path.slice(0, 120)} is not in the package`);
    return path;
  };
  const uploadUrl = (file: string, value: unknown) => {
    const url = str(file, value, 'url', 2048);
    if (
      !/^\/uploads\/[A-Za-z0-9._\-/]+$/.test(url) ||
      url.includes('..') ||
      url.includes('//')
    )
      fail(file, `invalid url ${url.slice(0, 120)}`);
    return url;
  };
  const assets = array(P.assets, readJson(pkg, P.assets), 10_000).map((raw) => {
    if (!isObject(raw)) fail(P.assets, 'items must be objects');
    return {
      id: uuid(P.assets, raw.id, 'id'),
      name: str(P.assets, raw.name, 'name', 200),
      kind: str(P.assets, raw.kind, 'kind', 20),
      mimeType: str(P.assets, raw.mimeType, 'mimeType', 100),
      size: int(P.assets, raw.size, 'size', 0, 2_147_483_647),
      width:
        raw.width === null || raw.width === undefined
          ? null
          : int(P.assets, raw.width, 'width', 0, 1_000_000),
      height:
        raw.height === null || raw.height === undefined
          ? null
          : int(P.assets, raw.height, 'height', 0, 1_000_000),
      url: uploadUrl(P.assets, raw.url),
      file: fileOf(P.assets, raw.file, 'project/assets/'),
    };
  });
  unique(P.assets, assets, (asset) => asset.id, 'asset');
  const media = array(P.media, readJson(pkg, P.media), 10_000).map((raw) => {
    if (!isObject(raw)) fail(P.media, 'items must be objects');
    return {
      url: uploadUrl(P.media, raw.url),
      file: fileOf(P.media, raw.file, 'project/media/'),
    };
  });
  unique(P.media, media, (item) => item.url, 'media url');

  return {
    project,
    screens,
    documents,
    components,
    codeAssets,
    eventHandlers,
    languages,
    translations,
    glossary,
    tags,
    datasources,
    runtimeRoles,
    assets,
    media,
  };
}
