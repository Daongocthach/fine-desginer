import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen as view } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/render'
import type { AgentProposal } from '../types'
import { AgentProposalDialog } from './AgentProposalDialog'

const screen = { id: 's1', projectId: 'p1', name: 'Main', width: 800, height: 600 }

function proposal(overrides: Partial<AgentProposal> = {}): AgentProposal {
  return {
    kind: 'proposal',
    valid: true,
    warnings: [],
    model: 'lệnh nhanh',
    revision: 1,
    baseVersion: 2,
    operations: [],
    appliedSkills: [],
    normalizedProposal: { assistantMessage: 'Đổi tên tag', design: { widgets: [] } },
    ...overrides,
  }
}

function renderDialog(value: AgentProposal, onApply = vi.fn()) {
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <AgentProposalDialog proposal={value} screen={screen} applying={false} onApply={onApply} onClose={vi.fn()} />
    </QueryClientProvider>,
  )
  return onApply
}

describe('AgentProposalDialog', () => {
  it('lists tag changes and applies a proposal that only changes tags', () => {
    const onApply = renderDialog(
      proposal({
        tagOperations: [
          {
            type: 'CREATE_TAG',
            tagId: 't1',
            tag: { datasourceId: 'd1', name: 'TK1_Level', address: 'ns=2;s=TK1', dataType: 'Double', unit: '%' },
          },
          { type: 'UPDATE_TAG', tagId: 't2', name: 'P101_Run', patch: { name: 'Bom101_Run' } },
          { type: 'DELETE_TAG', tagId: 't3', name: 'Old_Tag' },
        ],
        lint: { score: 88, counts: { error: 0, warning: 2, info: 2 }, issues: [] },
        steps: [{ tool: 'rename_tags', ok: true, summary: 'rename_tags: 1' }],
      }),
    )
    expect(view.getByText(/Tạo 1 · Sửa 1 · Xóa 1/)).toBeInTheDocument()
    expect(view.getByText(/TK1_Level — Double, %/)).toBeInTheDocument()
    expect(view.getByText(/P101_Run → name: Bom101_Run/)).toBeInTheDocument()
    expect(view.getByText(/Chỉ tag không được dùng/)).toBeInTheDocument()
    expect(view.getByText('Điểm bố cục: 88/100')).toBeInTheDocument()
    const apply = view.getByRole('button', { name: 'Áp dụng 3 thay đổi' })
    fireEvent.click(apply)
    expect(onApply).toHaveBeenCalledOnce()
  })

  it('summarizes glossary terms of a translation and applies them', () => {
    const onApply = renderDialog(
      proposal({
        glossaryOperations: [
          { key: 'lich_su', texts: { vi: 'Lịch sử', en: 'History' }, isNew: true },
          { key: 'start', texts: { zh: '启动' }, isNew: false },
        ],
      }),
    )
    expect(view.getByText(/Thêm 1 khóa · Bổ sung bản dịch 1 khóa/)).toBeInTheDocument()
    expect(view.getByText(/vi: Lịch sử · en: History/)).toBeInTheDocument()
    fireEvent.click(view.getByRole('button', { name: 'Áp dụng 2 thay đổi' }))
    expect(onApply).toHaveBeenCalledOnce()
  })

  it('keeps apply disabled when nothing changes', () => {
    renderDialog(proposal())
    expect(view.getByRole('button', { name: /Áp dụng 0 thao tác/ })).toBeDisabled()
  })
})
