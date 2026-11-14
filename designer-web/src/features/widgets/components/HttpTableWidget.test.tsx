import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { HttpTableSourceContext, type HttpTableSource } from '../hooks/useHttpTableRows'
import type { DesignerWidget } from '../types'
import { HttpTableWidget } from './HttpTableWidget'

const PROJECT = '00000000-0000-4000-8000-0000000000a1'

function widget(config: Record<string, unknown> = {}): DesignerWidget {
  return {
    id: 'http-table-1',
    type: 'HTTP_TABLE',
    x: 0,
    y: 0,
    width: 600,
    height: 300,
    rotation: 0,
    zIndex: 0,
    config: {
      httpDatasource: 'security_users',
      httpColumns: [
        { title: 'User', path: 'username' },
        { title: 'Roles', path: 'roles.name' },
      ],
      httpShowSearch: true,
      ...config,
    },
  }
}

const USERS = [
  { id: 1, username: 'admin', roles: [{ name: 'Super Administrator' }] },
  { id: 3, username: 'Thach', roles: [] },
]

function withSource(source: HttpTableSource, children: ReactNode) {
  return <HttpTableSourceContext.Provider value={source}>{children}</HttpTableSourceContext.Provider>
}

describe('HttpTableWidget', () => {
  it('shows the column headers and a hint on the design canvas without calling the API', () => {
    const call = vi.fn()
    renderWithProviders(<HttpTableWidget widget={widget()} projectId={PROJECT} />)
    expect(screen.getByText('User')).toBeInTheDocument()
    expect(screen.getByText('Roles')).toBeInTheDocument()
    expect(screen.getByText('Dữ liệu hiển thị khi màn hình chạy.')).toBeInTheDocument()
    expect(call).not.toHaveBeenCalled()
  })

  it('asks the user to choose a datasource when none is set', () => {
    renderWithProviders(<HttpTableWidget widget={widget({ httpDatasource: '' })} projectId={PROJECT} runtime />)
    expect(screen.getByText('Chọn một datasource HTTP API trong bảng thuộc tính.')).toBeInTheDocument()
  })

  it('loads the rows through the source and renders each configured path', async () => {
    const call = vi.fn().mockResolvedValue(USERS)
    renderWithProviders(
      withSource({ key: 'test', call }, <HttpTableWidget widget={widget()} projectId={PROJECT} runtime />),
    )
    expect(await screen.findByText('admin')).toBeInTheDocument()
    expect(screen.getByText('Super Administrator')).toBeInTheDocument()
    expect(screen.getByText('Thach')).toBeInTheDocument()
    expect(call).toHaveBeenCalledWith(PROJECT, 'security_users')
  })

  it('shows the message of a call that does not return a list', async () => {
    const call = vi.fn().mockResolvedValue({ detail: 'nope' })
    renderWithProviders(
      withSource({ key: 'test-not-list', call }, <HttpTableWidget widget={widget()} projectId={PROJECT} runtime />),
    )
    expect(await screen.findByText('HTTP API không trả về danh sách.')).toBeInTheDocument()
  })

  it('filters the loaded rows with the search box', async () => {
    const call = vi.fn().mockResolvedValue(USERS)
    const user = userEvent.setup()
    renderWithProviders(
      withSource({ key: 'test-search', call }, <HttpTableWidget widget={widget()} projectId={PROJECT} runtime />),
    )
    await screen.findByText('admin')
    await user.type(screen.getByRole('textbox', { name: 'Tìm kiếm' }), 'thach')
    expect(screen.queryByText('admin')).not.toBeInTheDocument()
    expect(screen.getByText('Thach')).toBeInTheDocument()
  })

  it('keeps only the rows matching the bound filter text', async () => {
    const call = vi.fn().mockResolvedValue(USERS)
    renderWithProviders(
      withSource(
        { key: 'test-filter-text', call },
        <HttpTableWidget widget={widget({ filterText: 'THACH' })} projectId={PROJECT} runtime />,
      ),
    )
    await screen.findByText('Thach')
    expect(screen.queryByText('admin')).not.toBeInTheDocument()
  })

  it('draws the panel header with title, subtitle and search', () => {
    renderWithProviders(
      <HttpTableWidget widget={widget({ httpShowHeader: true, title: 'User Management', httpSubtitle: 'Central accounts' })} projectId={PROJECT} />,
    )
    expect(screen.getByRole('heading', { name: 'User Management' })).toBeInTheDocument()
    expect(screen.getByText('Central accounts')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Tìm kiếm' })).toBeInTheDocument()
  })
})
