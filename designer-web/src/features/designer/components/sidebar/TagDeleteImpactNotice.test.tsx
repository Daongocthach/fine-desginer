import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/render'
import { getTagUsages } from '../../services/tag-usages.service'
import { TagDeleteImpactNotice } from './TagDeleteImpactNotice'

vi.mock('../../services/tag-usages.service', () => ({ getTagUsages: vi.fn() }))

const usage = { screenName: 'Main', widgetName: 'Speed', widgetId: 'w1', detail: 'value' }

describe('TagDeleteImpactNotice', () => {
  it('tells which bindings are removed and which references become broken', async () => {
    vi.mocked(getTagUsages).mockResolvedValue({
      usages: [
        { ...usage, tagId: 'tag-a', kind: 'binding', screenId: 's1' },
        { ...usage, tagId: 'tag-a', kind: 'write', screenId: 's2' },
        { ...usage, tagId: 'tag-b', kind: 'binding', screenId: 's1' },
      ],
      broken: [],
      unusedTagIds: [],
    })
    const onShowUsages = vi.fn()
    renderWithProviders(<TagDeleteImpactNotice projectId="p1" tagId="tag-a" onShowUsages={onShowUsages} />)

    expect(await screen.findByText('Đang dùng ở 2 chỗ trên 2 màn hình')).toBeInTheDocument()
    expect(screen.getByText('1 liên kết sẽ được gỡ khỏi các màn hình.')).toBeInTheDocument()
    expect(screen.getByText(/1 chỗ khác .* sẽ thành tham chiếu hỏng/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Nơi dùng' }))
    expect(onShowUsages).toHaveBeenCalledTimes(1)
  })

  it('says when the tag is not used', async () => {
    vi.mocked(getTagUsages).mockResolvedValue({ usages: [], broken: [], unusedTagIds: ['tag-a'] })
    renderWithProviders(<TagDeleteImpactNotice projectId="p1" tagId="tag-a" onShowUsages={() => {}} />)
    expect(await screen.findByText('Biến chưa được dùng ở đâu.')).toBeInTheDocument()
  })

  it('reports a failed check', async () => {
    vi.mocked(getTagUsages).mockRejectedValue(new Error('offline'))
    renderWithProviders(<TagDeleteImpactNotice projectId="p1" tagId="tag-a" onShowUsages={() => {}} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Không kiểm tra được nơi dùng biến.')
  })
})
