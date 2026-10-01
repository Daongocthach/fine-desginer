/** Names of the entry points of a script: its named, exported function declarations. */
export function scriptFunctions(source: string): string[] {
  return [
    ...new Set([...source.matchAll(/^\s*export\s+(?:async\s+)?function\s+([\w$]+)\s*\(/gm)].map((match) => match[1])),
  ]
}
