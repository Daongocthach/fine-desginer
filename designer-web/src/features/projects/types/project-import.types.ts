export type ImportWarningCode =
  | 'CUSTOM_CODE_ID'
  | 'CUSTOM_CODE_URL'
  | 'DATASOURCE_UNMAPPED'
  | 'RUNTIME_ACCESS_RESET'
  | 'TRANSLATIONS_SKIPPED'
  | 'DOCUMENT_WARNINGS'

/** `code` + `params` are translated (`projects.import.warnings.<code>`); `message` is the server's English fallback. */
export interface ImportWarning {
  code: ImportWarningCode | string
  message: string
  params: Record<string, string | number>
}

export interface ImportDatasource {
  id: string
  name: string
  type: string
  tagCount: number
}

/** Validated package waiting for the user's choices (kept by the server for one hour). */
export interface ProjectImportPreview {
  importId: string
  expiresAt: string
  package: {
    packageFormat: number
    builtAt: string
    release: { version: string; createdAt: string; note: string | null }
    runtime: { name: string; version: string; buildId: string }
  }
  project: {
    name: string
    code: string
    description: string | null
    screenWidth: number
    screenHeight: number
    screens: number
    components: number
    codeAssets: number
    assets: number
    languages: string[]
    tags: number
    runtimeRoles: number
  }
  datasources: ImportDatasource[]
  warnings: ImportWarning[]
}

export interface ProjectImportCommitPayload {
  name: string
  code?: string
  /** Each package connection is created in the new project or left unconfigured (`targetId: null`). */
  datasourceMappings: Array<{ sourceId: string; createConnection: true } | { sourceId: string; targetId: null }>
}

export interface ProjectImportResult {
  project: { id: string; name: string; status: 'STOPPED' }
  warnings: ImportWarning[]
}
