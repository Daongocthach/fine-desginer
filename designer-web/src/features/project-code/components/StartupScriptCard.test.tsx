import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { getProjectStartup, runProjectStartup, updateProjectStartup } from '../services'
import type { CodeAsset, ProjectStartup } from '../types'
import { defaultStartupFunction } from '../utils/startup.utils'
import { StartupScriptCard } from './StartupScriptCard'

vi.mock('../services', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services')>()),
  getProjectStartup: vi.fn(),
  updateProjectStartup: vi.fn(),
  runProjectStartup: vi.fn(),
}))

const script = (id: string, name: string, source: string) =>
  ({ id, projectId: 'p1', kind: 'SCRIPT', name, source, revision: 1, usages: [] }) as CodeAsset
const scripts = [
  script('s1', 'start.js', 'export function prepare() {}\nexport async function onStart(ctx) {}'),
  script('s2', 'util.js', 'export const x = 1'),
]
const off: ProjectStartup = { scriptId: null, function: null, run: null }

beforeAll(() => {
  // Radix Select needs these pointer APIs, which jsdom lacks.
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => undefined
  Element.prototype.scrollIntoView ??= () => undefined
})

beforeEach(() => {
  vi.mocked(getProjectStartup).mockResolvedValue(off)
  vi.mocked(updateProjectStartup).mockImplementation((_projectId, input) => Promise.resolve({ ...input, run: null }))
  vi.mocked(runProjectStartup).mockResolvedValue(off)
})

describe('StartupScriptCard', () => {
  it('prefers onStart, else the first exported function', () => {
    expect(defaultStartupFunction(['a', 'onStart'])).toBe('onStart')
    expect(defaultStartupFunction(['a', 'b'])).toBe('a')
    expect(defaultStartupFunction([])).toBeUndefined()
  })

  it('shows the last run with its error and log, and runs again only while the project runs', async () => {
    vi.mocked(getProjectStartup).mockResolvedValue({
      scriptId: 's1',
      function: 'onStart',
      run: {
        status: 'FAILED',
        scriptId: 's1',
        scriptName: 'start.js',
        function: 'onStart',
        startedAt: '2026-10-31T00:00:00.000Z',
        finishedAt: '2026-10-31T00:00:01.000Z',
        error: 'Error: Tag is read-only',
        logs: [{ level: 'log', message: 'starting', at: '2026-10-31T00:00:00.000Z' }],
      },
    })
    const { rerender } = renderWithProviders(
      <StartupScriptCard projectId="p1" scripts={scripts} canEdit projectRunning={false} />,
    )
    expect(await screen.findByText('Lỗi')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Tag is read-only')
    expect(screen.getByText('starting')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Chạy lại' })).toBeDisabled()

    rerender(<StartupScriptCard projectId="p1" scripts={scripts} canEdit projectRunning />)
    fireEvent.click(screen.getByRole('button', { name: 'Chạy lại' }))
    await waitFor(() => expect(runProjectStartup).toHaveBeenCalledWith('p1'))
  })

  it('turns the startup script off', async () => {
    vi.mocked(getProjectStartup).mockResolvedValue({ scriptId: 's1', function: 'onStart', run: null })
    const user = userEvent.setup()
    renderWithProviders(<StartupScriptCard projectId="p1" scripts={scripts} canEdit projectRunning={false} />)
    const fileSelect = await screen.findByRole('combobox', { name: 'File script' })
    await waitFor(() => expect(fileSelect).toHaveTextContent('start.js'))
    await user.click(fileSelect)
    await user.click(await screen.findByRole('option', { name: 'Không chạy' }))
    await waitFor(() => expect(updateProjectStartup).toHaveBeenCalledWith('p1', { scriptId: null, function: null }))
  })
})
