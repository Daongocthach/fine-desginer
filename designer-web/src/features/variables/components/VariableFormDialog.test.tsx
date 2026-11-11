import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { createProjectVariable, updateProjectVariable } from '../services'
import type { ProjectVariable } from '../types'
import { VariableFormDialog } from './VariableFormDialog'

vi.mock('../services', () => ({
  createProjectVariable: vi.fn(),
  updateProjectVariable: vi.fn(),
  listProjectVariables: vi.fn(),
  deleteProjectVariable: vi.fn(),
  writeProjectVariable: vi.fn(),
  writeRuntimeVariable: vi.fn(),
}))

const variable: ProjectVariable = {
  id: 'v1',
  projectId: 'p1',
  datasourceId: 'ds',
  name: 'weather',
  dataType: 'JSON',
  scope: 'PROJECT',
  access: 'READ_WRITE',
  createdAt: '2026-10-13T00:00:00.000Z',
  updatedAt: '2026-10-13T00:00:00.000Z',
}

describe('VariableFormDialog', () => {
  beforeEach(() => vi.clearAllMocks())

  it('creates a variable with only a name and a type', async () => {
    vi.mocked(createProjectVariable).mockResolvedValue(variable)
    const onOpenChange = vi.fn()
    renderWithProviders(<VariableFormDialog projectId="p1" variable={null} onOpenChange={onOpenChange} />)

    fireEvent.change(screen.getByRole('textbox', { name: /Tên biến/ }), { target: { value: ' weather ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tạo biến' }))

    await waitFor(() =>
      expect(createProjectVariable).toHaveBeenCalledWith('p1', {
        name: 'weather',
        dataType: 'NUMBER',
        scope: 'PROJECT',
      }),
    )
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  })

  it('refuses invalid names without calling the server', async () => {
    renderWithProviders(<VariableFormDialog projectId="p1" variable={null} onOpenChange={vi.fn()} />)

    fireEvent.change(screen.getByRole('textbox', { name: /Tên biến/ }), { target: { value: '1 bad' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tạo biến' }))

    expect(await screen.findByText(/không bắt đầu bằng số/)).toBeInTheDocument()
    expect(createProjectVariable).not.toHaveBeenCalled()
  })

  it('renames without sending an unchanged type', async () => {
    vi.mocked(updateProjectVariable).mockResolvedValue({ ...variable, name: 'forecast' })
    renderWithProviders(<VariableFormDialog projectId="p1" variable={variable} onOpenChange={vi.fn()} />)

    fireEvent.change(screen.getByRole('textbox', { name: /Tên biến/ }), { target: { value: 'forecast' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))

    await waitFor(() => expect(updateProjectVariable).toHaveBeenCalledWith('p1', 'v1', { name: 'forecast' }))
  })

  it('shows the server error', async () => {
    vi.mocked(createProjectVariable).mockRejectedValue(new Error('A variable named weather already exists'))
    renderWithProviders(<VariableFormDialog projectId="p1" variable={null} onOpenChange={vi.fn()} />)

    fireEvent.change(screen.getByRole('textbox', { name: /Tên biến/ }), { target: { value: 'weather' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tạo biến' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('already exists')
  })
})
