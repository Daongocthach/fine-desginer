/** A literal for the snippet: numbers and booleans as typed, everything else as a JSON string. */
function literalOf(value: string): string {
  const trimmed = value.trim()
  if (trimmed === '') return 'null'
  if (/^-?\d+(\.\d+)?$/.test(trimmed) || trimmed === 'true' || trimmed === 'false') return trimmed
  return JSON.stringify(value)
}

/** The script line that calls the function, with the test values as the example arguments. */
export function buildScriptSnippet(name: string, varNames: readonly string[], values: Record<string, string>): string {
  const callName = JSON.stringify(name.trim() || 'function_name')
  if (varNames.length === 0) return `await ctx.api(${callName})`
  const pairs = varNames.map((varName) => `${varName}: ${literalOf(values[varName] ?? '')}`).join(', ')
  return `await ctx.api(${callName}, { ${pairs} })`
}
