export interface CodeAsset {
  id: string
  projectId: string
  kind: 'HTML' | 'SCRIPT'
  name: string
  source: string
  revision: number
  usages: { widgetId: string; widgetName: string; screenId: string; screenName: string }[]
}
export type CodeInput = Pick<CodeAsset, 'kind' | 'name' | 'source'>

/** Supported entry points are named exported function declarations. */
export function scriptFunctions(source: string): string[] {
  return [
    ...new Set([...source.matchAll(/^\s*export\s+(?:async\s+)?function\s+([\w$]+)\s*\(/gm)].map((match) => match[1])),
  ]
}
