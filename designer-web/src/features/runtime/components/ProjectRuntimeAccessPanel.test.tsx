import { screen } from '@testing-library/react'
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
  it('shows all sections vertically without sidebar tabs', () => {
    renderWithProviders(<ProjectRuntimeAccessPanel projectId="project" canManage />)
    const database = screen.getByTestId('database')
    const sections = screen.getAllByTestId('settings')
    expect(sections).toHaveLength(1)
    const roles = screen.getByTestId('roles')
    const users = screen.getByTestId('users')
    expect(database.compareDocumentPosition(sections[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(sections[0].compareDocumentPosition(roles) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(roles.compareDocumentPosition(users) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('keeps account administration hidden for read-only project members', () => {
    renderWithProviders(<ProjectRuntimeAccessPanel projectId="project" canManage={false} />)
    expect(screen.getByTestId('database')).toBeInTheDocument()
    expect(screen.queryByTestId('users')).not.toBeInTheDocument()
  })
})
