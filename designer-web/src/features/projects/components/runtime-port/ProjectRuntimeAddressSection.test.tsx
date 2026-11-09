import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import * as clipboardUtils from '@/features/settings/utils/clipboard'
import * as hooks from '../../hooks/useProjectRuntimePort'
import type { Project } from '../../types'
import { ProjectRuntimeAddressSection } from './ProjectRuntimeAddressSection'

vi.mock('@/features/settings/utils/clipboard', () => ({
  copyText: vi.fn(),
}))

vi.mock('../../hooks/useProjectRuntimePort', () => ({
  useProjectRuntimePort: vi.fn(),
  useSetProjectRuntimePort: vi.fn(),
}))

const sampleProject: Project = {
  id: 'proj-1',
  code: 'P01',
  name: 'Demo Project',
  description: 'Test description',
  thumbnailUrl: null,
  ownerId: 'u1',
  status: 'RUNNING',
  publishedAt: '2026-11-09T00:00:00Z',
  publishedVersion: '1.0.0',
  runtimePort: 9001,
  screenWidth: 1920,
  screenHeight: 1080,
  createdAt: '2026-11-09T00:00:00Z',
  updatedAt: '2026-11-09T00:00:00Z',
  tagsCount: 5,
  defaultScreenId: null,
  accessPermission: 'ADMIN',
  _count: { members: 1, screens: 2 },
}

describe('ProjectRuntimeAddressSection', () => {
  it('renders runtime address and port badge, and copies on button click', async () => {
    vi.mocked(hooks.useProjectRuntimePort).mockReturnValue({
      data: { runtimePort: 9001, first: 9001, last: 9050 },
      isLoading: false,
    } as unknown as ReturnType<typeof hooks.useProjectRuntimePort>)
    const mutateAsync = vi.fn().mockResolvedValue({})
    vi.mocked(hooks.useSetProjectRuntimePort).mockReturnValue({
      mutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof hooks.useSetProjectRuntimePort>)
    vi.mocked(clipboardUtils.copyText).mockResolvedValue(true)

    renderWithProviders(<ProjectRuntimeAddressSection project={sampleProject} />)

    expect(screen.getByText(':9001')).toBeInTheDocument()
    const copyButton = screen.getByRole('button', { name: /Sao chép|Copy/i })
    fireEvent.click(copyButton)
    expect(clipboardUtils.copyText).toHaveBeenCalled()
  })

  it('hides port input when feature is disabled (first is null)', () => {
    vi.mocked(hooks.useProjectRuntimePort).mockReturnValue({
      data: { runtimePort: null, first: null, last: null },
      isLoading: false,
    } as unknown as ReturnType<typeof hooks.useProjectRuntimePort>)
    vi.mocked(hooks.useSetProjectRuntimePort).mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof hooks.useSetProjectRuntimePort>)

    renderWithProviders(<ProjectRuntimeAddressSection project={{ ...sampleProject, runtimePort: null }} />)

    expect(screen.queryByLabelText(/Cổng runtime|Runtime port/i)).not.toBeInTheDocument()
  })

  it('saves custom port and clears port on unassign', async () => {
    vi.mocked(hooks.useProjectRuntimePort).mockReturnValue({
      data: { runtimePort: 9001, first: 9001, last: 9050 },
      isLoading: false,
    } as unknown as ReturnType<typeof hooks.useProjectRuntimePort>)
    const mutateAsync = vi.fn().mockResolvedValue({})
    vi.mocked(hooks.useSetProjectRuntimePort).mockReturnValue({
      mutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof hooks.useSetProjectRuntimePort>)

    renderWithProviders(<ProjectRuntimeAddressSection project={sampleProject} />)

    const input = screen.getByLabelText(/Cổng runtime|Runtime port/i)
    fireEvent.change(input, { target: { value: '9005' } })

    const saveButton = screen.getByRole('button', { name: /Lưu|Save/i })
    fireEvent.click(saveButton)
    expect(mutateAsync).toHaveBeenCalledWith({ projectId: 'proj-1', port: 9005 })

    const unassignButton = screen.getByRole('button', { name: /Bỏ gán|Unassign/i })
    fireEvent.click(unassignButton)
    expect(mutateAsync).toHaveBeenCalledWith({ projectId: 'proj-1', port: null })
  })
})
