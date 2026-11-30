import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { addProjectMember, findMemberCandidates } from '../../services'
import type { ProjectMember, ProjectMemberCandidate } from '../../types'
import { AddMemberForm } from './AddMemberForm'

vi.mock('../../services')

const candidates: ProjectMemberCandidate[] = [
  { id: 'u-1', username: 'alice', displayName: 'Alice', role: 'ENGINEER', status: 'ACTIVE' },
  { id: 'u-2', username: 'bob', displayName: null, role: 'OPERATOR', status: 'ACTIVE' },
]

describe('AddMemberForm', () => {
  beforeEach(() => {
    // Radix popover and cmdk need browser APIs that jsdom lacks.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
    Element.prototype.scrollIntoView = vi.fn()
    vi.mocked(findMemberCandidates).mockResolvedValue(candidates)
    vi.mocked(addProjectMember).mockResolvedValue({ id: 'm-1' } as ProjectMember)
  })

  it('lists users without typing and adds the picked one with the manage right', async () => {
    const user = userEvent.setup()
    renderWithProviders(<AddMemberForm projectId="p-1" maxPermission="ADMIN" canGrantMemberManagement />)

    await user.click(screen.getByRole('combobox', { name: /người dùng/i }))
    expect(findMemberCandidates).toHaveBeenCalledWith('p-1', '', expect.anything())
    await user.click(await screen.findByText('Alice'))
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: /thêm/i }))

    await waitFor(() =>
      expect(addProjectMember).toHaveBeenCalledWith('p-1', {
        userId: 'u-1',
        permission: 'ADMIN',
        canManageMembers: true,
      }),
    )
  })

  it('hides the manage right for member managers', () => {
    renderWithProviders(<AddMemberForm projectId="p-1" maxPermission="EDIT" canGrantMemberManagement={false} />)
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })
})
