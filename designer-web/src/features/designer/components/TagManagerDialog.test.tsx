import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { getProjectTagSummary, listProjectTagPage, readTagValues } from '@/features/tags/services'
import { TagManagerDialog } from './TagManagerDialog'

vi.mock('@/features/tags/services', async (original) => ({
  ...(await original<typeof import('@/features/tags/services')>()),
  getProjectTagSummary: vi.fn(),
  listProjectTagPage: vi.fn(),
  readTagValues: vi.fn(),
}))
vi.mock('@/features/variables/services', async (original) => ({
  ...(await original<typeof import('@/features/variables/services')>()),
  listProjectVariables: vi.fn(async () => []),
}))
beforeEach(() => {
  vi.mocked(getProjectTagSummary).mockResolvedValue({
    total: 2,
    matched: 2,
    groups: [{ datasourceId: 'ds', name: 'PLC', count: 2 }],
  })
  vi.mocked(listProjectTagPage).mockResolvedValue({
    total: 2,
    offset: 0,
    limit: 200,
    items: [
      { id: 't1', name: 'MotorRun', datasourceId: 'ds', dataType: 'BOOL', address: 'MotorRun', externalId: 'MotorRun' },
      {
        id: 't2',
        name: 'Pressure',
        datasourceId: 'ds',
        dataType: 'DOUBLE',
        address: 'Pressure',
        externalId: 'Pressure',
        unit: 'bar',
      },
    ],
  })
  vi.mocked(readTagValues).mockResolvedValue({ mode: 'live', timestamp: '', values: {}, errors: [] })
})

describe('shared tag manager selection', () => {
  it('puts attach/change buttons beside the corresponding tags without nested buttons', async () => {
    const onPickTag = vi.fn()
    renderWithProviders(
      <TagManagerDialog projectId="p1" open onOpenChange={vi.fn()} attachedTagIds={['t1']} onPickTag={onPickTag} />,
    )
    await waitFor(() =>
      expect(screen.getAllByTitle('Kéo biến vào canvas để liên kết hoặc tạo widget hiển thị')).toHaveLength(2),
    )
    const rows = screen.getAllByTitle('Kéo biến vào canvas để liên kết hoặc tạo widget hiển thị')
    fireEvent.click(within(rows[0].parentElement!).getByRole('button', { name: 'Đổi' }))
    expect(onPickTag).toHaveBeenLastCalledWith(expect.objectContaining({ id: 't1', name: 'MotorRun' }))
    fireEvent.click(within(rows[1].parentElement!).getByRole('button', { name: 'Gắn tag' }))
    expect(onPickTag).toHaveBeenLastCalledWith(expect.objectContaining({ id: 't2', name: 'Pressure', unit: 'bar' }))
    expect(document.querySelector('button button')).toBeNull()
  })
})
