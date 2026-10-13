export interface CodeAsset {
  id: string
  projectId: string
  kind: 'HTML' | 'SCRIPT'
  name: string
  source: string
  /** Optimistic concurrency token; send it back when updating. */
  revision: number
  usages: CodeUsage[]
}

/** Where a code asset is used (server: ProjectCodeService.usages). */
export interface CodeUsage {
  /** `widget`: a widget action or legacy widget key; `screen` / `project`: an event handler. */
  kind?: 'widget' | 'screen' | 'project'
  widgetId: string | null
  widgetName: string | null
  screenId: string | null
  screenName: string | null
  handlerId?: string
  event?: string | null
  function?: string | null
}

export type CodeInput = Pick<CodeAsset, 'kind' | 'name' | 'source'>

export type SaveCodeInput = CodeInput & { id?: string; revision?: number; force?: boolean }
