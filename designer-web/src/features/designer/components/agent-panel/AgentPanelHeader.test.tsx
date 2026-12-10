import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { AgentPanelHeader } from './AgentPanelHeader'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}))

describe('AgentPanelHeader', () => {
  it('renders the visible panel title and conversation controls when canEdit is true', () => {
    const onNewChat = vi.fn()
    const onViewChange = vi.fn()
    render(
      <AgentPanelHeader
        canEdit
        view="chat"
        hasUnread={false}
        title="New chat"
        otherBusyCount={0}
        onViewChange={onViewChange}
        onNewChat={onNewChat}
      />,
    )

    const heading = screen.getByRole('heading', { level: 2, name: 'designer.sidebar.menu.agent' })
    expect(heading).toBeInTheDocument()
    expect(heading).not.toHaveClass('sr-only')
    expect(screen.getByText('New chat')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'designer.agent.conversations.startNewChat' }))
    expect(onNewChat).toHaveBeenCalledTimes(1)
  })

  it('still renders the visible panel title when canEdit is false', () => {
    render(
      <AgentPanelHeader
        canEdit={false}
        view="chat"
        hasUnread={false}
        title="New chat"
        otherBusyCount={0}
        onViewChange={vi.fn()}
        onNewChat={vi.fn()}
      />,
    )

    expect(screen.getByRole('heading', { level: 2, name: 'designer.sidebar.menu.agent' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'designer.agent.conversations.startNewChat' })).not.toBeInTheDocument()
  })
})
