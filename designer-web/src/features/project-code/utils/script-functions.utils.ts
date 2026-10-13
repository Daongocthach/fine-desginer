import { scriptFunctionNames } from './script-exports'

/** Names of the entry points of a script: every exported function (declaration, `const f = () =>`, `export { a as b }`). */
export function scriptFunctions(source: string): string[] {
  return scriptFunctionNames(source)
}
