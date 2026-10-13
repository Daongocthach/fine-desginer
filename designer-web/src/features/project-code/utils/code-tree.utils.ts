import type { CodeAsset } from '../types'
import { parseScriptExports, type ScriptExports } from './script-exports'
import { scriptImportGraph } from './script-imports'

export interface ScriptFileInfo {
  asset: CodeAsset
  /** Last part of the name (`pumps/start.js` → `start.js`). */
  fileName: string
  analysis: ScriptExports
  /** Names of the scripts importing this one. */
  importedBy: string[]
}

export interface ScriptFolder {
  /** Full folder path (`pumps/valves`), '' for the root. */
  path: string
  name: string
  folders: ScriptFolder[]
  files: ScriptFileInfo[]
}

/**
 * Scripts of a project as a tree of virtual folders: a `/` in a script name
 * is a folder (`pumps/start.js`). Each file carries its exported functions,
 * syntax error and the scripts that import it.
 */
export function buildScriptTree(assets: readonly CodeAsset[], search = ''): ScriptFolder {
  const scripts = assets.filter((asset) => asset.kind === 'SCRIPT')
  const { edges } = scriptImportGraph(scripts)
  const importers = new Map<string, string[]>()
  for (const script of scripts)
    for (const target of edges.get(script.id) ?? [])
      importers.set(target, [...(importers.get(target) ?? []), script.name])
  const root: ScriptFolder = { path: '', name: '', folders: [], files: [] }
  const query = search.trim().toLowerCase()
  for (const asset of [...scripts].sort((a, b) => a.name.localeCompare(b.name))) {
    const analysis = parseScriptExports(asset.source)
    if (
      query &&
      !asset.name.toLowerCase().includes(query) &&
      !analysis.functions.some((fn) => fn.name.toLowerCase().includes(query))
    )
      continue
    const parts = asset.name.split('/').filter(Boolean)
    const fileName = parts.pop() ?? asset.name
    let folder = root
    for (const part of parts) {
      const path = folder.path ? `${folder.path}/${part}` : part
      let child = folder.folders.find((item) => item.path === path)
      if (!child) {
        child = { path, name: part, folders: [], files: [] }
        folder.folders.push(child)
      }
      folder = child
    }
    folder.files.push({ asset, fileName, analysis, importedBy: importers.get(asset.id) ?? [] })
  }
  return root
}
