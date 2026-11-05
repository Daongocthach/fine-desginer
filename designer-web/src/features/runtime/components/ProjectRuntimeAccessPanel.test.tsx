import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { ProjectRuntimeAccessPanel } from './ProjectRuntimeAccessPanel'

vi.mock('../hooks/useRuntimeAdmin', () => ({
  useRuntimeRoles: () => ({ data: [], isPending: false, isError: false }),
}))
vi.mock('./RuntimeDatabaseSection', () => ({
  RuntimeDatabaseSection: () => <div data-testid="database" />,
}))
vi.mock('./RuntimeSettingsSection', () => ({
  RuntimeSettingsSection: () => <div data-testid="settings" />,
}))
vi.mock('./RuntimeRolesSection', () => ({ RuntimeRolesSection: () => <div data-testid="roles" /> }))
vi.mock('./RuntimeUsersSection', () => ({ RuntimeUsersSection: () => <div data-testid="users" /> }))

describe('ProjectRuntimeAccessPanel', () => {
  it('shows one part at a time, accounts first', async () => {
    const user = userEvent.setup()
    renderWithProviders(<ProjectRuntimeAccessPanel projectId="project" canManage />)
    expect(screen.getAllByRole('tab')).toHaveLength(4)
    expect(screen.getByTestId('users')).toBeInTheDocument()
    expect(screen.queryByTestId('roles')).not.toBeInTheDocument()
    expect(screen.queryByTestId('database')).not.toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: /^(Roles|Role|角色)$/ }))
    expect(screen.getByTestId('roles')).toBeInTheDocument()
    expect(screen.queryByTestId('users')).not.toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: /^(Database|数据库)$/ }))
    expect(screen.getByTestId('database')).toBeInTheDocument()
  })

  it('hides the accounts tab for read-only project members', () => {
    renderWithProviders(<ProjectRuntimeAccessPanel projectId="project" canManage={false} />)
    expect(screen.getAllByRole('tab')).toHaveLength(3)
    expect(screen.getByTestId('roles')).toBeInTheDocument()
    expect(screen.queryByTestId('users')).not.toBeInTheDocument()
  })
})
