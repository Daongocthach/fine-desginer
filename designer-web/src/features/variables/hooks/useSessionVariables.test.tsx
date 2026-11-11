import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ScriptWriters } from '@/features/project-code/components/ScriptRuntime'
import { useSessionVariables } from './useSessionVariables'

const variables = [
  { id: 'v-mode', name: 'view_mode', dataType: 'NUMBER' },
  { id: 'v-page', name: 'page', dataType: 'STRING' },
]

function setup() {
  const serverWriter = vi.fn().mockResolvedValue(true)
  const server: ScriptWriters = {
    writeTag: vi.fn().mockResolvedValue(undefined),
    getVar: vi.fn().mockResolvedValue('server'),
    setVar: vi.fn().mockResolvedValue(undefined),
  }
  const hook = renderHook(({ list }) => useSessionVariables(list), {
    initialProps: { list: variables },
  })
  return { hook, serverWriter, server }
}

describe('useSessionVariables', () => {
  it('keeps session writes in the client and never calls the server', async () => {
    const { hook, serverWriter } = setup()
    const writeTag = hook.result.current.wrapTagWriter(serverWriter)
    await act(async () => {
      expect(await writeTag('v-mode', '2')).toBe(true)
    })
    expect(serverWriter).not.toHaveBeenCalled()
    const merged = hook.result.current.mergeValues({})
    expect(merged['v-mode']).toMatchObject({ value: 2, quality: 'GOOD' })
    expect(merged['v-page']).toMatchObject({ value: '' })
  })

  it('passes writes of other tags to the server writer', async () => {
    const { hook, serverWriter } = setup()
    const writeTag = hook.result.current.wrapTagWriter(serverWriter)
    await writeTag('other-tag', 1)
    expect(serverWriter).toHaveBeenCalledWith('other-tag', 1)
  })

  it('reports a value that does not fit the type as a failed write', async () => {
    const { hook, serverWriter } = setup()
    const writeTag = hook.result.current.wrapTagWriter(serverWriter)
    expect(await writeTag('v-mode', 'abc')).toBe(false)
    expect(hook.result.current.mergeValues({})['v-mode']).toMatchObject({ value: 0 })
  })

  it('reads and writes session variables by name, case-insensitively, in script writers', async () => {
    const { hook, server } = setup()
    const writers = hook.result.current.wrapScriptWriters(server)!
    await act(async () => {
      await writers.setVar('VIEW_MODE', 1)
    })
    expect(await writers.getVar('view_mode')).toBe(1)
    expect(server.setVar).not.toHaveBeenCalled()
    expect(await writers.getVar('weather')).toBe('server')
    await writers.writeTag('v-page', 'home')
    expect(server.writeTag).not.toHaveBeenCalled()
    expect(await writers.getVar('page')).toBe('home')
  })

  it('keeps values across a change of the variable list for the same tag IDs', async () => {
    const { hook } = setup()
    const serverWriter = vi.fn()
    await act(async () => {
      await hook.result.current.wrapVariableWriter(serverWriter)('page', 'a')
    })
    hook.rerender({ list: [...variables] })
    expect(hook.result.current.mergeValues({})['v-page']).toMatchObject({ value: 'a' })
    expect(serverWriter).not.toHaveBeenCalled()
  })
})
