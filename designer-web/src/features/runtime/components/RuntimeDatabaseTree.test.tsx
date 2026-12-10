import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { RuntimeSchemaTable } from '../types/runtime.types'
import { RuntimeDatabaseTree } from './RuntimeDatabaseTree'

const sampleSchemaTables: RuntimeSchemaTable[] = [
  {
    name: 'users',
    rowCount: 42,
    columns: [
      { name: 'id', type: 'INTEGER', primaryKey: true, notNull: true, defaultValue: null },
      { name: 'username', type: 'TEXT', primaryKey: false, notNull: true, defaultValue: null },
    ],
  },
  {
    name: 'logs',
    rowCount: 100,
    columns: [
      { name: 'id', type: 'INTEGER', primaryKey: true, notNull: true, defaultValue: null },
      { name: 'message', type: 'TEXT', primaryKey: false, notNull: false, defaultValue: null },
    ],
  },
]

describe('RuntimeDatabaseTree', () => {
  it('renders tables without repeating the database file summary', () => {
    renderWithProviders(
      <RuntimeDatabaseTree
        projectId="p1"
        canManage={true}
        schemaTables={sampleSchemaTables}
        onOpenQueryTool={vi.fn()}
        onEditTableData={vi.fn()}
        onRefresh={vi.fn()}
        onDropTable={vi.fn()}
        onTruncateTable={vi.fn()}
      />,
    )

    expect(screen.queryByText('runtime.db')).not.toBeInTheDocument()
    expect(screen.getByText('Bảng')).toBeInTheDocument()
    expect(screen.getByText('Bảng').parentElement).toHaveTextContent('Bảng2')
    expect(screen.getByText('users')).toBeInTheDocument()
    expect(screen.getByText('logs')).toBeInTheDocument()
  })

  it('expands table on single click to show columns without opening table dialog popup', () => {
    const onEditTableData = vi.fn()

    renderWithProviders(
      <RuntimeDatabaseTree
        projectId="p1"
        canManage={true}
        schemaTables={sampleSchemaTables}
        onOpenQueryTool={vi.fn()}
        onEditTableData={onEditTableData}
        onRefresh={vi.fn()}
        onDropTable={vi.fn()}
        onTruncateTable={vi.fn()}
      />,
    )

    // Columns initially collapsed
    expect(screen.queryByText('username')).not.toBeInTheDocument()

    // Single click on table name expands column list
    const usersTableNode = screen.getByText('users')
    fireEvent.click(usersTableNode)

    expect(screen.getByText('username')).toBeInTheDocument()
    expect(screen.getByText('PK')).toBeInTheDocument()
    expect(onEditTableData).not.toHaveBeenCalled()
  })

  it('triggers onOpenQueryTool on double click of a table', () => {
    const onOpenQueryTool = vi.fn()

    renderWithProviders(
      <RuntimeDatabaseTree
        projectId="p1"
        canManage={true}
        schemaTables={sampleSchemaTables}
        onOpenQueryTool={onOpenQueryTool}
        onEditTableData={vi.fn()}
        onRefresh={vi.fn()}
        onDropTable={vi.fn()}
        onTruncateTable={vi.fn()}
      />,
    )

    const usersTableNode = screen.getByText('users')
    fireEvent.doubleClick(usersTableNode)

    expect(onOpenQueryTool).toHaveBeenCalledWith({
      sql: 'SELECT * FROM "users" LIMIT 100;',
      autoRun: true,
    })
  })

  it('opens context menu on right click', () => {
    renderWithProviders(
      <RuntimeDatabaseTree
        projectId="p1"
        canManage={true}
        schemaTables={sampleSchemaTables}
        onOpenQueryTool={vi.fn()}
        onEditTableData={vi.fn()}
        onRefresh={vi.fn()}
        onDropTable={vi.fn()}
        onTruncateTable={vi.fn()}
      />,
    )

    const usersTableNode = screen.getByText('users')
    fireEvent.contextMenu(usersTableNode)

    expect(screen.getByText('Xem 100 dòng đầu')).toBeInTheDocument()
    expect(screen.getByText('Xem tất cả dòng')).toBeInTheDocument()
    expect(screen.getByText('Đếm số dòng')).toBeInTheDocument()
    expect(screen.getByText('Sửa dữ liệu')).toBeInTheDocument()
    expect(screen.getByText('Thêm cột')).toBeInTheDocument()
    expect(screen.getByText('Đổi tên bảng')).toBeInTheDocument()
    expect(screen.getByText('Xóa toàn bộ dữ liệu')).toBeInTheDocument()
    expect(screen.getByText('Xóa bảng')).toBeInTheDocument()
  })
})
