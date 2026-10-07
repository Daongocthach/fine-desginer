import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from '@/common/components/ui/sonner'
import { ApiError } from '@/services/api'
import { renderWithProviders } from '@/test/render'
import * as services from '../services'
import type { Datasource } from '../types'
import { ConnectionFormDialog } from './ConnectionFormDialog'

vi.mock('../services', () => ({
  createDatasource: vi.fn(),
  testDatasourceConnection: vi.fn(),
  updateDatasource: vi.fn(),
  deleteDatasource: vi.fn(),
}))

vi.mock('@/common/components/ui/sonner', () => ({
  toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() },
}))

const existing: Datasource[] = [
  {
    id: 'ds-1',
    projectId: 'p1',
    externalId: 'mqtt-1',
    name: 'Broker',
    type: 'MQTT',
    config: { endpoint: 'mqtt://broker:1883' },
  },
]

function renderDialog(onClose = vi.fn()) {
  renderWithProviders(
    <ConnectionFormDialog open projectId="p1" protocolSelectable existing={existing} onClose={onClose} />,
  )
  return { onClose, user: userEvent.setup() }
}

describe('ConnectionFormDialog', () => {
  beforeEach(() => {
    vi.mocked(services.createDatasource).mockResolvedValue({
      id: 'ds-2',
      projectId: 'p1',
      externalId: 'opc_ua-2',
      name: 'OPC UA Simulator',
      type: 'OPC_UA',
    })
  })

  it('closes and says the connection was created when only the follow-up test fails', async () => {
    vi.mocked(services.testDatasourceConnection).mockRejectedValue(new ApiError('ECONNREFUSED'))
    const { onClose, user } = renderDialog()

    await user.click(screen.getByRole('button', { name: 'Tạo kết nối' }))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(services.createDatasource).toHaveBeenCalledTimes(1)
    expect(toast.warning).toHaveBeenCalledWith('Đã tạo kết nối, nhưng kiểm tra kết nối thất bại: ECONNREFUSED')
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('keeps the dialog open with the server error when creating fails', async () => {
    vi.mocked(services.createDatasource).mockRejectedValue(new ApiError('Endpoint đã được sử dụng'))
    const { onClose, user } = renderDialog()

    await user.click(screen.getByRole('button', { name: 'Tạo kết nối' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Endpoint đã được sử dụng')
    expect(onClose).not.toHaveBeenCalled()
    expect(services.testDatasourceConnection).not.toHaveBeenCalled()
  })

  it('reports a duplicate name on the field and does not submit', async () => {
    const { user } = renderDialog()
    const name = screen.getByLabelText(/Tên kết nối/)

    await user.clear(name)
    await user.type(name, ' broker ')

    expect(await screen.findByText('Tên kết nối đã tồn tại.')).toBeInTheDocument()
    expect(name).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('button', { name: 'Tạo kết nối' })).toBeDisabled()
    expect(services.createDatasource).not.toHaveBeenCalled()
  })
})
