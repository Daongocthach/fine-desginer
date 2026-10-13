import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { CodeAsset } from '@/features/project-code/types'
import { ProjectCodeTab } from './ProjectCodeTab'

const usage = (widgetId: string) => ({
  kind: 'widget' as const,
  widgetId,
  widgetName: `Widget ${widgetId}`,
  screenId: 'screen-1',
  screenName: 'Main',
  event: 'CLICK',
  function: 'start',
})

const assets: CodeAsset[] = [
  {
    id: 'a',
    projectId: 'p1',
    kind: 'SCRIPT',
    name: 'pumps/start.js',
    source: 'export function start(ctx) {}',
    revision: 1,
    usages: [usage('w1'), usage('w2')],
  },
  {
    id: 'b',
    projectId: 'p1',
    kind: 'SCRIPT',
    name: 'unused.js',
    source: 'export const idle = () => {}',
    revision: 1,
    usages: [],
  },
  { id: 'c', projectId: 'p1', kind: 'SCRIPT', name: 'broken.js', source: 'export function (', revision: 1, usages: [] },
  { id: 'd', projectId: 'p1', kind: 'HTML', name: 'card.html', source: '<p></p>', revision: 1, usages: [] },
]

vi.mock('@/features/project-code/hooks/useProjectCode', () => ({
  useProjectCode: () => ({ data: assets, isPending: false, error: null, refetch: vi.fn() }),
}))
vi.mock('@/features/projects/hooks', () => ({
  useProject: () => ({ data: { id: 'p1', accessPermission: 'EDIT' } }),
}))

describe('ProjectCodeTab', () => {
  it('shows usage counts, unused files, functions, folders and syntax errors', () => {
    renderWithProviders(<ProjectCodeTab projectId="p1" />)
    const scripts = screen.getByRole('region', { name: 'Scripts' })
    // Virtual folder from the name.
    expect(within(scripts).getByText('pumps')).toBeInTheDocument()
    const used = within(scripts).getByText('start.js').closest('div')!.parentElement!
    expect(within(used).getByLabelText('Đang dùng ở 2 chỗ')).toHaveTextContent('2')
    expect(within(used).getByText('start()')).toBeInTheDocument()
    expect(within(used).queryByText('Không dùng')).toBeNull()
    const idle = within(scripts).getByText('unused.js').closest('div')!.parentElement!
    expect(within(idle).getByText('Không dùng')).toBeInTheDocument()
    expect(within(scripts).getByText('Lỗi dòng 1')).toBeInTheDocument()
    // Legacy HTML is out of the script list, in its own collapsed group.
    expect(within(scripts).queryByText('card.html')).toBeNull()
    expect(screen.getByText('HTML (cũ) · 1 file')).toBeInTheDocument()
  })
})
