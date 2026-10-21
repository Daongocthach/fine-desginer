import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AgentSettings, AgentUsage } from '@/features/designer/types'
import { AgentSettingsDialog } from './AgentSettingsDialog'

const settings: AgentSettings = {
  connected: true,
  message: '',
  defaultModel: 'ag/gemini-3.8-flash-low',
  models: [{ id: 'ag/gemini-3.8-flash-low', vision: true }],
  defaultSkills: [],
}

function renderDialog(usage?: AgentUsage) {
  return render(
    <AgentSettingsDialog
      settings={settings}
      initialSkills={[]}
      initialModel=""
      canEdit
      refreshing={false}
      onRefresh={vi.fn()}
      usage={usage}
      onRefreshUsage={vi.fn()}
      onSave={vi.fn()}
      onClose={vi.fn()}
    />,
  )
}

describe('AgentSettingsDialog', () => {
  it('shows the model the automatic choice uses', () => {
    renderDialog()
    expect(screen.getByRole('combobox', { name: 'Model AI' })).toHaveTextContent('Tự động · ag/gemini-3.8-flash-low')
  })

  it('lists the remaining quota of each account', () => {
    renderDialog({
      configured: true,
      fetchedAt: '2026-10-20T00:00:00.000Z',
      accounts: [
        {
          provider: 'antigravity',
          name: 'Tài khoản chính',
          plan: 'Pro',
          quotas: [
            { key: 'gemini_session', label: 'Gemini (5h)', remainingPercent: 8, resetAt: '2026-10-20T05:00:00.000Z' },
            { key: 'gemini_weekly', label: 'Gemini (Weekly)', remainingPercent: 64, resetAt: null },
          ],
        },
      ],
    })
    expect(screen.getByText('Quota còn lại')).toBeInTheDocument()
    expect(screen.getByText('Tài khoản chính')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Gemini (5h)' })).toHaveAttribute('aria-valuenow', '8')
    expect(screen.getByText('8%')).toHaveClass('text-destructive')
    expect(screen.getByText('64%')).toBeInTheDocument()
  })

  it('explains how to enable the quota view', () => {
    renderDialog({ configured: false, accounts: [], fetchedAt: '2026-10-20T00:00:00.000Z' })
    expect(screen.getByText(/AI_ROUTER_PASSWORD/)).toBeInTheDocument()
  })
})
