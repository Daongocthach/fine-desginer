import { act, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { useAuthStore } from '@/providers/auth/authStore'
import { renderWithProviders } from '@/test/render'
import type { User } from '@/types/user.types'
import { otherOnlineUsers } from '../utils/presence-client.utils'
import { DesignerHeader } from './DesignerHeader'

const me = { id: 'u-me', username: 'me', displayName: 'Me Self', role: 'ENGINEER' } as User

const presence = (id: string, displayName: string, tab = 'a') => ({
  presenceId: `${id}:${tab}`,
  id,
  username: id,
  displayName,
})

describe('otherOnlineUsers', () => {
  it('drops the signed-in user and counts each user once', () => {
    const users = [presence('u-me', 'Me'), presence('u-1', 'An'), presence('u-1', 'An', 'b'), presence('u-2', 'Binh')]
    expect(otherOnlineUsers(users, 'u-me').map((user) => user.id)).toEqual(['u-1', 'u-2'])
  })
})

describe('DesignerHeader online avatars', () => {
  beforeEach(() => {
    useAuthStore.setState({ user: me })
  })

  const renderHeader = (onlineUsers: ReturnType<typeof presence>[]) =>
    renderWithProviders(<DesignerHeader projectName="Demo" onlineUsers={onlineUsers} />)

  it('stacks the other editor behind the signed-in user', async () => {
    renderHeader([presence('u-me', 'Me Self'), presence('u-1', 'An Nguyen')])
    const trigger = screen.getByRole('button', { name: /2 người đang online/i })
    act(() => trigger.focus())
    expect(await screen.findByRole('tooltip')).toHaveTextContent('An Nguyen')
    expect(trigger.textContent).toContain('AN')
  })

  it('shows a single avatar when nobody else is editing', () => {
    renderHeader([presence('u-me', 'Me Self')])
    expect(screen.queryByRole('button', { name: /người đang online/i })).not.toBeInTheDocument()
  })

  it('collapses extra editors into a +N chip', () => {
    renderHeader([
      presence('u-1', 'An Nguyen'),
      presence('u-2', 'Binh Tran'),
      presence('u-3', 'Chi Le'),
      presence('u-4', 'Dung Pham'),
      presence('u-5', 'Em Vo'),
    ])
    expect(screen.getByRole('button', { name: /6 người đang online/i }).textContent).toContain('+2')
  })
})
