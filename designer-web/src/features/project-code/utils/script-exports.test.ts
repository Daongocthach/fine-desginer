import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import fixtures from './script-exports.fixtures.json'
import { parseScriptExports, scriptFunctionNames } from './script-exports'
import { scriptFunctions } from './script-functions.utils'

const SERVER_FIXTURE = resolve(__dirname, '../../../../../designer-server/src/hmi-core/script-exports.fixtures.json')

describe('parseScriptExports (shared fixture)', () => {
  it.each(fixtures.map((fixture) => [fixture.name, fixture] as const))('%s', (_name, fixture) => {
    const result = parseScriptExports(fixture.source)
    expect(result.functions).toEqual(fixture.expected.functions)
    expect(result.imports).toEqual(fixture.expected.imports)
    const expectedError = 'syntaxError' in fixture.expected ? fixture.expected.syntaxError : undefined
    if (expectedError) {
      expect(result.syntaxError).toMatchObject(expectedError)
      expect(result.syntaxError?.message).not.toMatch(/\(\d+:\d+\)$/)
    } else {
      expect(result.syntaxError).toBeUndefined()
    }
  })

  // The web copy of the fixture must match the server copy (skipped when the
  // web package is checked out on its own).
  it.skipIf(!existsSync(SERVER_FIXTURE))('fixture is identical to the server copy', () => {
    expect(JSON.parse(readFileSync(SERVER_FIXTURE, 'utf8'))).toEqual(fixtures)
  })
})

describe('scriptFunctions', () => {
  it('recognises every export form, including export const arrows', () => {
    const source = [
      'export function a() {}',
      'export async function b() {}',
      'export const c = () => {}',
      'function d() {}',
      'export { d as e }',
    ].join('\n')
    expect(scriptFunctionNames(source)).toEqual(['a', 'b', 'c', 'e'])
    expect(scriptFunctions(source)).toEqual(['a', 'b', 'c', 'e'])
  })

  it('is empty for an unparsable script', () => {
    expect(scriptFunctions('export function (')).toEqual([])
  })
})
