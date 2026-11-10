import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { createTag, listProjectTags } from '@/features/tags/services'
import type { Tag } from '@/features/tags/types'
import { createDatasource, deleteDatasource, updateDatasource } from '../services'
import { previewHttpApi } from '../services/http-api.service'
import type { Datasource } from '../types'
import { HttpApiTagDialog } from './HttpApiTagDialog'

vi.mock('../services', async (original) => ({
  ...(await original<typeof import('../services')>()),
  createDatasource: vi.fn(),
  updateDatasource: vi.fn(),
  deleteDatasource: vi.fn(),
}))
vi.mock('../services/http-api.service', () => ({ previewHttpApi: vi.fn() }))
vi.mock('@/features/tags/services', async (original) => ({
  ...(await original<typeof import('@/features/tags/services')>()),
  createTag: vi.fn(),
  listProjectTags: vi.fn(),
}))
const datasource: Datasource = {
  id: 'ds',
  projectId: 'p',
  externalId: 'api',
  name: 'running_products',
  type: 'HTTP_API',
  config: {
    url: 'http://factory.local/api?area=x9',
    method: 'GET',
    headers: {},
    body: null,
    rowsPath: 'data',
    keyColumn: 'setno',
    pollIntervalMs: 5000,
  },
}
const tag: Tag = {
  id: 'tag',
  datasourceId: 'ds',
  externalId: '2/product',
  address: '2/product',
  name: 'running_products.2.product',
  dataType: 'String',
  access: 'READ',
}
const result = {
  success: true,
  columns: [
    { key: 'setno', type: 'number' as const },
    { key: 'product', type: 'string' as const },
  ],
  rows: [
    { setno: 2, product: 'A2002041' },
    { setno: 3, product: 'B3' },
  ],
  truncated: false,
}
beforeEach(() => {
  Element.prototype.scrollIntoView ??= () => undefined
  vi.clearAllMocks()
  vi.mocked(listProjectTags).mockResolvedValue([])
  vi.mocked(previewHttpApi).mockResolvedValue(result)
  vi.mocked(createDatasource).mockResolvedValue(datasource)
  vi.mocked(updateDatasource).mockResolvedValue(datasource)
  vi.mocked(deleteDatasource).mockResolvedValue(datasource)
  vi.mocked(createTag).mockResolvedValue(tag)
})
describe('HttpApiTagDialog', () => {
  it('previews server-side and attaches a READ cell; excludes the key column', async () => {
    const onPickTag = vi.fn()
    const onClose = vi.fn()
    renderWithProviders(
      <HttpApiTagDialog projectId="p" datasource={datasource} onPickTag={onPickTag} onClose={onClose} />,
    )
    expect(await screen.findByText('A2002041')).toBeInTheDocument()
    expect(previewHttpApi).toHaveBeenCalledWith(
      'p',
      expect.objectContaining({ url: datasource.config?.url, rowsPath: 'data' }),
    )
    expect(screen.queryByRole('button', { name: 'Gắn tag 2 / setno' })).not.toBeInTheDocument()
    const attach = screen.getByRole('button', { name: 'Gắn tag 2 / product' })
    await waitFor(() => expect(attach).toBeEnabled())
    fireEvent.click(attach)
    await waitFor(() => expect(onPickTag).toHaveBeenCalledWith(tag))
    expect(createTag).toHaveBeenCalledWith(
      expect.objectContaining({ datasourceId: 'ds', address: '2/product', dataType: 'String', access: 'READ' }),
    )
    expect(onClose).toHaveBeenCalledTimes(1)
  })
  it('reuses an attached tag and marks its cell', async () => {
    vi.mocked(listProjectTags).mockResolvedValue([tag])
    const onPickTag = vi.fn()
    renderWithProviders(
      <HttpApiTagDialog projectId="p" datasource={datasource} onPickTag={onPickTag} onClose={vi.fn()} />,
    )
    const attach = await screen.findByRole('button', { name: 'Gắn tag 2 / product' })
    await waitFor(() => expect(attach).toBeEnabled())
    expect(screen.getByLabelText('Đã là tag')).toBeInTheDocument()
    fireEvent.click(attach)
    await waitFor(() => expect(onPickTag).toHaveBeenCalledWith(tag))
    expect(createTag).not.toHaveBeenCalled()
  })
  it('creates an API before creating the selected tag', async () => {
    const onPickTag = vi.fn()
    renderWithProviders(<HttpApiTagDialog projectId="p" datasource={null} onPickTag={onPickTag} onClose={vi.fn()} />)
    fireEvent.change(screen.getByLabelText('Tên'), { target: { value: 'running_products' } })
    fireEvent.change(screen.getByLabelText('URL'), { target: { value: 'http://factory.local/api' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' }))
    fireEvent.change(screen.getByLabelText('Dòng'), { target: { value: 'data' } })
    fireEvent.click(screen.getByRole('button', { name: 'Chạy' }))
    const attach = await screen.findByRole('button', { name: /Gắn tag\s+\/ product/ })
    await waitFor(() => expect(attach).toBeEnabled())
    fireEvent.click(attach)
    await waitFor(() => expect(onPickTag).toHaveBeenCalledWith(tag))
    expect(createDatasource).toHaveBeenCalledWith(
      'p',
      expect.objectContaining({ type: 'HTTP_API', config: expect.objectContaining({ rowsPath: 'data' }) }),
    )
    expect(vi.mocked(createDatasource).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(createTag).mock.invocationCallOrder[0],
    )
  })
  it('saves edited headers, raw POST body and polling; invalid input disables save', async () => {
    renderWithProviders(<HttpApiTagDialog projectId="p" datasource={datasource} onClose={vi.fn()} />)
    await screen.findByText('A2002041')
    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' }))
    expect(screen.queryByLabelText('Body')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Headers'), { target: { value: 'bad header: value' } })
    expect(screen.getByRole('button', { name: 'Lưu' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Headers'), {
      target: { value: 'Authorization: Bearer example\nContent-Type: application/json' },
    })
    fireEvent.click(screen.getByRole('combobox', { name: 'Phương thức' }))
    fireEvent.click(await screen.findByRole('option', { name: 'POST' }))
    fireEvent.change(screen.getByLabelText('Body'), { target: { value: '{"area":"x9"}' } })
    fireEvent.change(screen.getByLabelText('Chu kỳ (ms)'), { target: { value: '2000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
    await waitFor(() => expect(updateDatasource).toHaveBeenCalled())
    expect(updateDatasource).toHaveBeenCalledWith(
      'p',
      'ds',
      expect.objectContaining({
        config: expect.objectContaining({
          method: 'POST',
          body: '{"area":"x9"}',
          headers: { Authorization: 'Bearer example', 'Content-Type': 'application/json' },
          pollIntervalMs: 2000,
        }),
      }),
    )
  })
  it('invalidates old cells when the URL changes and rejects non-HTTP URLs', async () => {
    renderWithProviders(
      <HttpApiTagDialog projectId="p" datasource={datasource} onPickTag={vi.fn()} onClose={vi.fn()} />,
    )
    await screen.findByText('A2002041')
    fireEvent.change(screen.getByLabelText('URL'), { target: { value: 'file:///tmp/data' } })
    expect(screen.queryByText('A2002041')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Chạy' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Lưu' })).toBeDisabled()
  })
  it.each([
    { ...result, success: false, message: 'HTTP 503' },
    { ...result, truncated: true },
  ])('shows preview errors/truncation and no attach buttons', async (outcome) => {
    vi.mocked(previewHttpApi).mockResolvedValue(outcome)
    renderWithProviders(
      <HttpApiTagDialog projectId="p" datasource={datasource} onPickTag={vi.fn()} onClose={vi.fn()} />,
    )
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Gắn tag/ })).not.toBeInTheDocument()
  })
  it('edits and confirms deletion without a widget binding', async () => {
    const onClose = vi.fn()
    renderWithProviders(<HttpApiTagDialog projectId="p" datasource={datasource} onClose={onClose} />)
    await screen.findByText('A2002041')
    expect(screen.queryByRole('button', { name: /Gắn tag/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xóa' }))
    expect(deleteDatasource).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByRole('button', { name: 'Xóa', hidden: false }))
    await waitFor(() => expect(deleteDatasource).toHaveBeenCalledWith('p', 'ds'))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })
})
