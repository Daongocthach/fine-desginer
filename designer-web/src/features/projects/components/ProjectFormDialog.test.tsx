import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from '@/common/components/ui/sonner'
import { ApiError } from '@/services/api'
import { renderWithProviders } from '@/test/render'
import * as services from '../services'
import type { Project } from '../types'
import { ProjectFormDialog } from './ProjectFormDialog'

vi.mock('../services', () => ({
  createProject: vi.fn(),
  updateProject: vi.fn(),
  uploadProjectThumbnail: vi.fn(),
}))

vi.mock('@/common/components/ui/sonner', () => ({
  toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() },
}))

const created = { id: 'p1', name: 'Line 1', code: 'LINE-1', status: 'STOPPED' } as Project

describe('ProjectFormDialog', () => {
  beforeEach(() => {
    // jsdom has no object URLs; the picker only needs a preview string.
    URL.createObjectURL = vi.fn(() => 'blob:preview')
    URL.revokeObjectURL = vi.fn()
    vi.mocked(services.createProject).mockResolvedValue(created)
    vi.mocked(services.updateProject).mockResolvedValue(created)
  })
  afterEach(() => vi.clearAllMocks())

  it('keeps a created project when the image upload fails and retries without creating it twice', async () => {
    vi.mocked(services.uploadProjectThumbnail)
      .mockRejectedValueOnce(new ApiError('Ảnh quá lớn'))
      .mockResolvedValueOnce(created)
    const onClose = vi.fn()
    const user = userEvent.setup()
    renderWithProviders(<ProjectFormDialog open project={null} onClose={onClose} />)

    await user.type(screen.getByLabelText(/Tên dự án/), 'Line 1')
    const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]')
    if (!fileInput) throw new Error('file input missing')
    await user.upload(fileInput, new File(['png'], 'line.png', { type: 'image/png' }))
    await user.click(screen.getByRole('button', { name: 'Tạo dự án' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể tải ảnh lên: Ảnh quá lớn')
    expect(toast.warning).toHaveBeenCalledOnce()
    expect(onClose).not.toHaveBeenCalled()
    // The dialog now edits the project that was created.
    expect(screen.getByRole('heading', { name: 'Chỉnh sửa dự án' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Cập nhật' }))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(services.createProject).toHaveBeenCalledOnce()
    expect(services.updateProject).toHaveBeenCalledWith('p1', expect.objectContaining({ name: 'Line 1' }))
    expect(services.uploadProjectThumbnail).toHaveBeenCalledTimes(2)
  })

  it('rejects an unsupported image type before anything is uploaded', async () => {
    const user = userEvent.setup({ applyAccept: false })
    renderWithProviders(<ProjectFormDialog open project={null} onClose={vi.fn()} />)

    const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]')
    if (!fileInput) throw new Error('file input missing')
    await user.upload(fileInput, new File(['gif'], 'line.gif', { type: 'image/gif' }))

    expect(await screen.findByText('Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP.')).toBeInTheDocument()
    expect(services.uploadProjectThumbnail).not.toHaveBeenCalled()
  })
})
