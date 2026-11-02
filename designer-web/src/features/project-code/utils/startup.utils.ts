/** Function the startup script runs by default: `onStart` when the file has one, else its first. */
export function defaultStartupFunction(functions: readonly string[]): string | undefined {
  return functions.includes('onStart') ? 'onStart' : functions[0]
}
