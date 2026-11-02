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
  /** `widget`: a widget action or legacy widget key; `screen`: a screen event; `startup`: the project's startup function. */
  kind?: 'widget' | 'screen' | 'startup'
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

/** One line a startup script logged (`ctx.log`, `console.*`). */
export interface StartupRunLog {
  level: 'log' | 'info' | 'warn' | 'error'
  message: string
  at: string
}

/** Last run of the startup script on the server (server: StartupScriptsService). */
export interface StartupRun {
  status: 'RUNNING' | 'DONE' | 'FAILED' | 'STOPPED'
  scriptId: string
  scriptName: string
  function: string
  startedAt: string
  finishedAt: string | null
  error: string | null
  logs: StartupRunLog[]
}

/** Script function the server runs once when the project starts; both null when off. */
export interface ProjectStartup {
  scriptId: string | null
  function: string | null
  run: StartupRun | null
}
