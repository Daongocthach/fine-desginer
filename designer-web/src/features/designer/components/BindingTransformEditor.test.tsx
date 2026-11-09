import { useState } from 'react'
import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { WidgetConfig } from '@/features/widgets/types'
import { renderWithProviders } from '@/test/render'
import { BindingTransformEditor } from './BindingTransformEditor'

const initial = { rules: [{ op: '==', value: true, result: 'rgb(255, 0, 0)' }], defaultResult: '#000000' }

function Editor({
  onChange,
  initialValue = initial,
  property = 'borderColor',
}: {
  onChange: (transform: WidgetConfig) => void
  initialValue?: WidgetConfig
  property?: string
}) {
  const [transform, setTransform] = useState<WidgetConfig>(initialValue)
  return (
    <BindingTransformEditor
      property={property}
      transform={transform}
      onChange={(next) => {
        setTransform(next)
        onChange(next)
      }}
    />
  )
}

describe('BindingTransformEditor color rules', () => {
  it('keeps RGB values and lets users type HEX without losing focus or changing the condition', async () => {
    const onChange = vi.fn()
    renderWithProviders(<Editor onChange={onChange} />)
    const result = screen.getByRole('textbox', { name: 'Kết quả' })
    expect(result).toHaveValue('rgb(255, 0, 0)')
    const user = userEvent.setup()
    await user.clear(result)
    await user.type(result, '#22c55e')
    expect(result).toHaveFocus()
    expect(result).toHaveValue('#22c55e')
    expect(onChange).toHaveBeenLastCalledWith({ ...initial, rules: [{ op: '==', value: true, result: '#22c55e' }] })
    fireEvent.change(screen.getByRole('textbox', { name: 'Kết quả khi không khớp quy tắc nào' }), {
      target: { value: '#f008' },
    })
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ defaultResult: '#f008' }))
  })

  it('lets users pick a palette color for a rule', async () => {
    const onChange = vi.fn()
    renderWithProviders(<Editor onChange={onChange} />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Kết quả - Bảng màu' }))
    await user.click(screen.getByRole('button', { name: 'Green / Success' }))
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ rules: [{ op: '==', value: true, result: '#10b981' }] }),
    )
  })

  it('keeps numeric rule outputs numeric for non-color properties', () => {
    const onChange = vi.fn()
    renderWithProviders(
      <BindingTransformEditor
        property="value"
        transform={{ rules: [{ op: '>', value: 0, result: 1 }] }}
        onChange={onChange}
      />,
    )
    const result = screen.getByRole('textbox', { name: 'Kết quả' })
    fireEvent.blur(result, { target: { value: '42' } })
    expect(onChange).toHaveBeenCalledWith({ rules: [{ op: '>', value: 0, result: 42 }] })
    expect(screen.queryByRole('button', { name: 'Kết quả - Bảng màu' })).not.toBeInTheDocument()
  })
})

describe('guided binding tasks', () => {
  it('shows only color conditions until the user explicitly chooses a formula', async () => {
    renderWithProviders(<Editor onChange={() => {}} initialValue={{}} />)
    expect(screen.queryByRole('textbox', { name: 'Công thức' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Quy đổi giá trị' })).not.toBeInTheDocument()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Tính bằng công thức' }))
    expect(screen.getByPlaceholderText('value && !a')).toBeInTheDocument()
    expect(screen.getByText(/value là giá trị tag đang gắn/)).toBeInTheDocument()
  })

  it('applies threshold templates in runtime order and previews the first matching color', async () => {
    const onChange = vi.fn()
    renderWithProviders(<Editor onChange={onChange} initialValue={{ formula: 'value', scale: 1 }} />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Theo ngưỡng' }))
    const sample = screen.getByRole('textbox', { name: 'Thử giá trị tag' })
    for (const [value, color] of [
      ['95', '#ef4444'],
      ['85', '#f59e0b'],
      ['20', '#22c55e'],
    ]) {
      fireEvent.change(sample, { target: { value } })
      expect(screen.getByRole('status')).toHaveTextContent(color)
    }
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ formula: 'value', scale: 1 }))
  })

  it('converts a tag range and previews it without touching the PLC', async () => {
    const onChange = vi.fn()
    renderWithProviders(<Editor onChange={onChange} property="value" initialValue={{}} />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Quy đổi giá trị' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Tag: đến' }), { target: { value: '1000' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'Hiển thị: đến' }), { target: { value: '100' } })
    expect(onChange).toHaveBeenLastCalledWith({ scale: 0.1, offset: 0 })
    fireEvent.change(screen.getByRole('textbox', { name: 'Thử giá trị tag' }), { target: { value: '500' } })
    expect(screen.getByRole('status')).toHaveTextContent('50')
    onChange.mockClear()
    fireEvent.change(screen.getByRole('textbox', { name: 'Tag: đến' }), { target: { value: '0' } })
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('explains formula variables and previews combinations of tags', async () => {
    renderWithProviders(
      <Editor
        onChange={() => {}}
        initialValue={{
          formula: 'value && !a',
          formulaTags: { a: 'fault' },
          rules: [{ op: '==', value: true, result: '#22c55e' }],
          defaultResult: '#ef4444',
        }}
      />,
    )
    expect(screen.getByRole('status')).toHaveTextContent('Chưa tính được')
    fireEvent.change(screen.getByRole('textbox', { name: 'Giá trị thử cho a' }), { target: { value: 'false' } })
    expect(screen.getByRole('status')).toHaveTextContent('#22c55e')
    fireEvent.change(screen.getByRole('textbox', { name: 'Giá trị thử cho a' }), { target: { value: 'true' } })
    expect(screen.getByRole('status')).toHaveTextContent('#ef4444')
  })
})
