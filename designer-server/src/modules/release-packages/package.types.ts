import type { ScreenDocument } from '../../hmi-core';

/** Version of the package layout (manifest.json + dist/ + project/). */
export const PACKAGE_FORMAT = 1;
export const SUPPORTED_PACKAGE_FORMATS: readonly number[] = [PACKAGE_FORMAT];
export const PACKAGE_KIND = 'fine-designer-release';
/** Release snapshot formats an import can read (2 = ScreenDocuments). */
export const SUPPORTED_RELEASE_FORMATS: readonly number[] = [1, 2];

export const MANIFEST_FILE = 'manifest.json';
export const RUNTIME_CONFIG_FILE = 'runtime-config.json';

export const PROJECT_FILES = {
  project: 'project/project.json',
  screens: 'project/screens.json',
  documents: 'project/documents.json',
  components: 'project/components.json',
  codeAssets: 'project/code-assets.json',
  /** Optional: absent in packages built before event handlers. */
  eventHandlers: 'project/event-handlers.json',
  languages: 'project/languages.json',
  translations: 'project/translations.json',
  /** Optional: absent in packages built before the glossary. */
  glossary: 'project/glossary.json',
  tags: 'project/tags.json',
  datasources: 'project/datasources.json',
  runtimeRoles: 'project/runtime-roles.json',
  assets: 'project/assets.json',
  media: 'project/media.json',
} as const;

export interface ManifestFile {
  path: string;
  size: number;
  sha256: string;
}

export interface PackageManifest {
  kind: typeof PACKAGE_KIND;
  packageFormat: number;
  builtAt: string;
  release: {
    id: string;
    sequence: number;
    version: string;
    format: number;
    note: string | null;
    createdAt: string;
  };
  runtime: { name: string; version: string; buildId: string };
  project: {
    id: string;
    name: string;
    code: string;
    screenWidth: number;
    screenHeight: number;
    screenCount: number;
  };
  /** Every file of dist/ and project/ (manifest.json excluded), sorted by path. */
  files: ManifestFile[];
}

/** dist/runtime-config.json: public data of the release the Runtime build reads at start. */
export interface RuntimeReleaseConfig {
  projectId: string;
  releaseId: string;
  version: string;
  runtimeVersion: string;
  /** `/uploads/...` URLs copied into dist/media/ (same relative path). */
  media: string[];
  /** `asset:<id>` references and the upload URL of each asset. */
  assets: Record<string, string>;
}

export interface PackageProject {
  name: string;
  code: string;
  description: string | null;
  screenWidth: number;
  screenHeight: number;
  /** Absent in packages built before the project screen theme: light, no background. */
  screenTheme?: 'light' | 'dark';
  screenBackground?: string | null;
  defaultScreenId: string;
  /** `authMode` is no longer used; `loginScreenId` is absent in packages built before sign-in screens. */
  runtime: {
    authMode: string;
    allowRegister: boolean;
    defaultRoleId: string | null;
    loginScreenId: string | null;
  };
}

export interface PackageScreen {
  id: string;
  name: string;
  description: string | null;
  type: string;
  width: number;
  height: number;
  isStartup: boolean;
  background: string | null;
  config: unknown;
}

export interface PackageComponent {
  id: string;
  key: string;
  kind: string;
  name: string;
  category: string;
  description: string | null;
  versions: Array<{ version: number; source: unknown }>;
}

/** Screen-level (screenId) or project-level (null) event handler. */
export interface PackageEventHandler {
  id: string;
  screenId: string | null;
  event: string;
  action: string;
  target: string | null;
  config: unknown;
  sortOrder: number;
}

export interface PackageCodeAsset {
  id: string;
  kind: string;
  name: string;
  source: string;
}

export interface PackageLanguage {
  locale: string;
  displayName: string;
  isDefault: boolean;
}

export interface PackageTranslation {
  widgetId: string;
  property: string;
  locale: string;
  value: string;
  status: string;
  sourceValue: string | null;
}

export interface PackageGlossaryTerm {
  key: string;
  texts: Record<string, string>;
}

export interface PackageTag {
  id: string;
  datasourceId: string;
  externalId: string;
  name: string;
  address: string;
  dataType: string;
  access: string;
  unit: string | null;
  config: unknown;
}

export interface PackageDatasource {
  id: string;
  name: string;
  type: string;
  externalId: string;
}

export interface PackageRuntimeRole {
  id: string;
  code: string;
  name: string;
  description: string | null;
  /** Runtime permission codes; packages built before permissions only had `canWrite`. */
  permissions: string[];
  startupScreenId: string | null;
  sortOrder: number;
}

export interface PackageAsset {
  id: string;
  name: string;
  kind: string;
  mimeType: string;
  size: number;
  width: number | null;
  height: number | null;
  /** URL in the source system (rewritten on import). */
  url: string;
  /** File of the package. */
  file: string;
}

/** Other `/uploads/...` files used by the release (screen images...). */
export interface PackageMedia {
  url: string;
  file: string;
}

export interface ProjectPackage {
  project: PackageProject;
  screens: PackageScreen[];
  documents: Record<string, ScreenDocument>;
  components: PackageComponent[];
  codeAssets: PackageCodeAsset[];
  eventHandlers?: PackageEventHandler[];
  languages: PackageLanguage[];
  translations: PackageTranslation[];
  /** Optional: absent in packages built before the glossary. */
  glossary?: PackageGlossaryTerm[];
  tags: PackageTag[];
  datasources: PackageDatasource[];
  runtimeRoles: PackageRuntimeRole[];
  assets: PackageAsset[];
  media: PackageMedia[];
}
