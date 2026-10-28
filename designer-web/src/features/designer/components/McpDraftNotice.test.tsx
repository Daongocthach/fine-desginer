import { fireEvent, screen as view, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { SavedScreenDesign } from '@/features/screens/types'
import * as services from '../services'
import { DesignerProvider } from '../stores/designer.store'
import type { AgentProposal, DesignerScreen } from '../types'
import { McpDraftNotice } from './McpDraftNotice'

const permission = vi.hoisted(() => ({ value: 'EDIT' }))

vi.mock('../services', () => ({ getMcpDraft: vi.fn(), applyMcpDraft: vi.fn(), discardMcpDraft: vi.fn() }))
vi.mock('@/features/projects/hooks', () => ({
  useProject: () => ({ data: { id: 'p1', accessPermission: permission.value } }),
}))
vi.mock('@/features/projects/hooks/useProjectLocalization', () => ({
  useProjectGlossary: () => ({ data: [] }),
  useProjectLanguages: () => ({ data: [] }),
}))

const screen = { id: 's1', projectId: 'p1', name: 'Main', width: 800, height: 600 } as DesignerScreen

const proposal: AgentProposal = {
  kind: 'proposal',
  valid: true,
  warnings: [],
  model: 'mcp',
  revision: 0,
  baseVersion: 2,
  operations: [{ type: 'UPDATE_WIDGET', widgetId: 'w1' } as AgentProposal['operations'][number]],
  appliedSkills: [],
  normalizedProposal: { assistantMessage: 'Đề xuất từ MCP.', design: { widgets: [] } },
  tagOperations: [{ type: 'DELETE_TAG', tagId: 't1', name: 'Old' }],
}

function renderNotice(onApplied = vi.fn()) {
  renderWithProviders(
    <DesignerProvider initial={{ screen, widgets: [] }}>
      <McpDraftNotice screenId="s1" onApplied={onApplied} />
    </DesignerProvider>,
  )
  return onApplied
}

afterEach(() => {
  permission.value = 'EDIT'
  vi.resetAllMocks()
})

describe('McpDraftNotice', () => {
  it('shows a pending MCP draft and applies the reviewed revision', async () => {
    vi.mocked(services.getMcpDraft).mockResolvedValue({ proposal, draftRevision: 7 })
    const saved = { id: 's1', designVersion: 3 } as SavedScreenDesign
    vi.mocked(services.applyMcpDraft).mockResolvedValue(saved)
    const onApplied = renderNotice()
    expect(await view.findByText(/Claude có đề xuất chờ duyệt cho màn hình này \(2 thay đổi\)/)).toBeInTheDocument()
    fireEvent.click(view.getByRole('button', { name: 'Xem' }))
    expect(view.getByText('Đề xuất từ Claude (MCP)')).toBeInTheDocument()
    fireEvent.click(view.getByRole('button', { name: 'Áp dụng 2 thay đổi' }))
    await waitFor(() => expect(onApplied).toHaveBeenCalledWith(saved))
    expect(services.applyMcpDraft).toHaveBeenCalledWith('s1', 7)
    await waitFor(() => expect(view.queryByRole('status')).not.toBeInTheDocument())
  })

  it('discards the draft from the dialog', async () => {
    vi.mocked(services.getMcpDraft).mockResolvedValue({ proposal, draftRevision: 1 })
    vi.mocked(services.discardMcpDraft).mockResolvedValue({ discarded: true })
    const onApplied = renderNotice()
    fireEvent.click(await view.findByRole('button', { name: 'Xem' }))
    fireEvent.click(view.getByRole('button', { name: 'Bỏ đề xuất' }))
    await waitFor(() => expect(view.queryByRole('status')).not.toBeInTheDocument())
    expect(services.discardMcpDraft).toHaveBeenCalledWith('s1')
    expect(view.queryByText('Đề xuất từ Claude (MCP)')).not.toBeInTheDocument()
    expect(onApplied).not.toHaveBeenCalled()
  })

  it('shows nothing without a draft or without edit permission', async () => {
    vi.mocked(services.getMcpDraft).mockResolvedValue({ proposal: null, draftRevision: null })
    renderNotice()
    await waitFor(() => expect(services.getMcpDraft).toHaveBeenCalled())
    expect(view.queryByRole('status')).not.toBeInTheDocument()

    vi.mocked(services.getMcpDraft).mockClear()
    permission.value = 'VIEW'
    renderNotice()
    expect(services.getMcpDraft).not.toHaveBeenCalled()
  })
})
