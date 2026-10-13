import { parse } from 'acorn'
import type { Node } from 'acorn'
import { findScriptByName, resolveScriptImport, scriptImportGraph, scriptLoadOrder } from './script-imports'

export interface ScriptModuleSource {
  id: string
  name: string
  /** Source with local imports replaced by `MODULE_TOKEN_PREFIX + id` (the frame swaps in blob URLs). */
  source: string
}

/** Placeholder of a local import inside a rewritten source. */
export const MODULE_TOKEN_PREFIX = 'fine-module:'

interface Replacement {
  start: number
  end: number
  text: string
}

interface LiteralNode {
  type: 'Literal'
  value: unknown
  start: number
  end: number
}

function collectSpecifiers(program: Node): LiteralNode[] {
  const found: LiteralNode[] = []
  const visit = (node: unknown) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) {
      node.forEach(visit)
      return
    }
    const item = node as Record<string, unknown> & { type?: string }
    if (
      (item.type === 'ImportDeclaration' ||
        item.type === 'ExportNamedDeclaration' ||
        item.type === 'ExportAllDeclaration' ||
        item.type === 'ImportExpression') &&
      item.source &&
      (item.source as { type?: string }).type === 'Literal'
    )
      found.push(item.source as LiteralNode)
    for (const value of Object.values(item)) visit(value)
  }
  visit(program)
  return found
}

/** Rewrites the local import specifiers of one script to module tokens; throws on a missing script. */
export function rewriteScriptImports(
  script: { name: string; source: string },
  scripts: ReadonlyArray<{ id: string; name: string }>,
): string {
  const program = parse(script.source, { ecmaVersion: 'latest', sourceType: 'module' })
  const replacements: Replacement[] = []
  for (const literal of collectSpecifiers(program)) {
    if (typeof literal.value !== 'string') continue
    const resolved = resolveScriptImport(script.name, literal.value)
    if (resolved.kind === 'external') continue
    if (resolved.kind === 'invalid') throw new Error(`${script.name}: import "${literal.value}": ${resolved.reason}`)
    const target = findScriptByName(scripts, resolved.name)
    if (!target) throw new Error(`${script.name}: imported script "${resolved.name}" does not exist`)
    replacements.push({ start: literal.start, end: literal.end, text: JSON.stringify(MODULE_TOKEN_PREFIX + target.id) })
  }
  let output = script.source
  for (const replacement of replacements.sort((a, b) => b.start - a.start))
    output = output.slice(0, replacement.start) + replacement.text + output.slice(replacement.end)
  return output
}

/**
 * Modules needed to run `rootId`: the script and every script it imports,
 * dependencies first, each once, with local imports rewritten to tokens.
 * Throws on a missing script, a missing import or an import cycle.
 */
export function bundleScript(
  scripts: ReadonlyArray<{ id: string; name: string; source: string }>,
  rootId: string,
): ScriptModuleSource[] {
  if (!scripts.some((script) => script.id === rootId)) throw new Error('Script not found')
  const { edges, problems } = scriptImportGraph(scripts)
  const order = scriptLoadOrder(edges, [rootId])
  const needed = new Set(order)
  const problem = problems.find((item) =>
    needed.has(scripts.find((script) => script.name === item.scriptName)?.id ?? ''),
  )
  if (problem) throw new Error(problem.message)
  return order.map((id) => {
    const script = scripts.find((item) => item.id === id)!
    return { id, name: script.name, source: rewriteScriptImports(script, scripts) }
  })
}
