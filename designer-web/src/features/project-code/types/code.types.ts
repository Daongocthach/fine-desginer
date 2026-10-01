export interface CodeAsset {
  id: string
  projectId: string
  kind: 'HTML' | 'SCRIPT'
  name: string
  source: string
  /** Optimistic concurrency token; send it back when updating. */
  revision: number
  usages: { widgetId: string; widgetName: string; screenId: string; screenName: string }[]
}

export type CodeInput = Pick<CodeAsset, 'kind' | 'name' | 'source'>

export type SaveCodeInput = CodeInput & { id?: string; revision?: number }
