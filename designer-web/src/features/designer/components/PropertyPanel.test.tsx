import userEvent from '@testing-library/user-event'
import { toast } from '@/common/components/ui/sonner'
import { ScreenRuntimeSection } from './ScreenRuntimeSection'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/render'
import { PropertyPanel } from './PropertyPanel'

vi.mock('@/common/components/ui/sonner', () => ({ toast: { info: vi.fn() } }))
vi.mock('@/features/screens/hooks', () => ({
  useProjectScreens: () => ({
    data: [
      { id: 'current', name: 'Current', config: {} },
      { id: 'master', name: 'Header', config: {} },
      { id: 'nested', name: 'Uses another master', config: { masterScreenId: 'master' } },
    ],
  }),
}))

// Radix Select uses pointer capture and scrolling APIs that jsdom does not implement.
beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.setPointerCapture ??= () => undefined
  Element.prototype.releasePointerCapture ??= () => undefined
  Element.prototype.scrollIntoView ??= () => undefined
})

describe('PropertyPanel', () => {
  it('shows the screen name and labelled size fields without a resolution preset', () => {
    renderWithProviders(<PropertyPanel screenName="Overview" screenWidth={1920} screenHeight={1080} />)

    // Screen name is editable
    const nameInput = screen.getByLabelText('Tên màn hình')
    expect(nameInput).not.toBeDisabled()

    // The resolution preset is not offered; width and height are plain, labelled number fields.
    expect(screen.queryByRole('combobox', { name: 'Kích thước mẫu' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Chiều rộng')).toHaveValue(1920)
    expect(screen.getByLabelText('Chiều cao')).toHaveValue(1080)
    expect(
      screen.queryByText('Kích thước được cài đặt ở phần Cài đặt dự án và áp dụng cho toàn bộ màn hình.'),
    ).not.toBeInTheDocument()
  })

  it('preserves screen name, geometry, color and background-image handlers', () => {
    const onScreenChange = vi.fn()
    renderWithProviders(
      <PropertyPanel
        screenName="Overview"
        screenWidth={1920}
        screenHeight={1080}
        backgroundColor="#ffffff"
        onScreenChange={onScreenChange}
      />,
    )

    const nameInput = screen.getByLabelText('Tên màn hình')
    fireEvent.change(nameInput, { target: { value: 'New Name' } })
    expect(onScreenChange).toHaveBeenCalledWith('screenName', 'New Name')
    fireEvent.change(screen.getByLabelText('Chiều rộng'), { target: { value: '50' } })
    expect(onScreenChange).toHaveBeenLastCalledWith('width', 100)
    fireEvent.change(screen.getByLabelText('Chiều cao'), { target: { value: '720' } })
    expect(onScreenChange).toHaveBeenLastCalledWith('height', 720)
    fireEvent.change(screen.getByLabelText('Màu nền'), { target: { value: '123456' } })
    expect(onScreenChange).toHaveBeenLastCalledWith('backgroundColor', '#123456')
    fireEvent.click(screen.getByRole('button', { name: 'Ảnh nền' }))
    expect(toast.info).toHaveBeenCalledWith('Chọn ảnh nền từ máy tính hoặc thư viện')
  })
  it('uses flat sections, stacked labels and only a collapsed grid disclosure', () => {
    const { container } = renderWithProviders(
      <PropertyPanel runtimeSection={<ScreenRuntimeSection screenId="current" onChange={vi.fn()} />} />,
    )
    expect(container.querySelector('.widget-inspector')).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual([
      'Nội dung',
      'Kích thước & vị trí',
      'Tô màu',
      'Khung & hiển thị khi vận hành',
      'Lưới & Căn chỉnh',
    ])
    expect(screen.getByRole('heading', { name: 'Nội dung' })).toHaveClass('sr-only')
    const grid = screen.getByRole('button', { name: 'Lưới & Căn chỉnh' })
    expect(grid).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByLabelText('Hiện lưới')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Bám dính lưới')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Màn hình khung (master)')).toBeInTheDocument()
    expect(screen.getByLabelText('Co giãn theo cửa sổ')).toBeInTheDocument()
  })

  it('keeps grid visibility, size, color and snapping editable after expanding', () => {
    const onScreenChange = vi.fn()
    renderWithProviders(
      <PropertyPanel showGrid gridSize={10} gridColor="#94a3b8" snapToGrid onScreenChange={onScreenChange} />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Lưới & Căn chỉnh' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Hiện lưới' }))
    expect(onScreenChange).toHaveBeenLastCalledWith('showGrid', false)
    fireEvent.change(screen.getByLabelText('Kích thước lưới'), { target: { value: '25' } })
    expect(onScreenChange).toHaveBeenLastCalledWith('gridSize', 25)
    fireEvent.change(screen.getByLabelText('Màu lưới'), { target: { value: '112233' } })
    expect(onScreenChange).toHaveBeenLastCalledWith('gridColor', '#112233')
    fireEvent.click(screen.getByRole('switch', { name: 'Bám dính lưới' }))
    expect(onScreenChange).toHaveBeenLastCalledWith('snapToGrid', false)
  })

  it('filters master candidates and preserves other runtime config on selection', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    renderWithProviders(
      <PropertyPanel
        runtimeSection={<ScreenRuntimeSection screenId="current" config={{ custom: true }} onChange={onChange} />}
      />,
    )
    await user.click(screen.getByRole('combobox', { name: 'Màn hình khung (master)' }))
    expect(screen.queryByRole('option', { name: 'Current' })).not.toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Uses another master' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('option', { name: 'Header' }))
    expect(onChange).toHaveBeenLastCalledWith({ custom: true, masterScreenId: 'master' })
    await user.click(screen.getByRole('combobox', { name: 'Co giãn theo cửa sổ' }))
    await user.click(screen.getByRole('option', { name: 'Kéo giãn lấp đầy' }))
    expect(onChange).toHaveBeenLastCalledWith({ custom: true, scaleMode: 'stretch' })
  })

  it('shows a missing master disabled and removes default runtime keys without losing other config', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    renderWithProviders(
      <PropertyPanel
        runtimeSection={
          <ScreenRuntimeSection
            screenId="current"
            config={{ custom: true, masterScreenId: 'missing', scaleMode: 'stretch' }}
            onChange={onChange}
          />
        }
      />,
    )
    await user.click(screen.getByRole('combobox', { name: 'Màn hình khung (master)' }))
    expect(screen.getByRole('option', { name: 'Không tìm thấy màn hình' })).toHaveAttribute('aria-disabled', 'true')
    await user.click(screen.getByRole('option', { name: 'Không dùng' }))
    expect(onChange).toHaveBeenLastCalledWith({ custom: true, scaleMode: 'stretch' })
    await user.click(screen.getByRole('combobox', { name: 'Co giãn theo cửa sổ' }))
    await user.click(screen.getByRole('option', { name: 'Vừa khít (giữ tỉ lệ)' }))
    expect(onChange).toHaveBeenLastCalledWith({ custom: true, masterScreenId: 'missing' })
  })
})
