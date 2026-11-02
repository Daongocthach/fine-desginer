import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { RuntimeUserForm } from './RuntimeUserForm'
import type { RuntimeUser } from '../types/runtime.types'

const { create, update } = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn() }))
vi.mock('../hooks/useRuntimeAdmin', () => ({
  useCreateRuntimeUser: () => ({ mutateAsync: create }),
  useUpdateRuntimeUser: () => ({ mutateAsync: update }),
  useRuntimeOrganization: () => ({ data: { departments: [], workshops: [] } }),
}))

describe('RuntimeUserForm', () => {
  it('saves account edits without requiring or resetting the password', async () => {
    const onSaved = vi.fn()
    const user = { id: 'user', employeeCode: 'OP01', department: 'Old', workshop: 'A', roleId: 'role' } as RuntimeUser
    renderWithProviders(<RuntimeUserForm projectId="project" roles={[]} user={user} onSaved={onSaved} />)
    const code = screen.getByDisplayValue('OP01')
    expect(code).toBeDisabled()
    fireEvent.change(screen.getByDisplayValue('Old'), { target: { value: 'New' } })
    fireEvent.submit(code.closest('form')!)
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        userId: 'user',
        payload: { department: 'New', workshop: 'A', roleId: 'role' },
      }),
    )
    expect(create).not.toHaveBeenCalled()
    expect(onSaved).toHaveBeenCalled()
  })
})
