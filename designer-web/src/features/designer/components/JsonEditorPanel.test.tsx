import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { JsonEditorPanel } from './JsonEditorPanel'

const saved = JSON.stringify({ screen: { name: 'Main' }, widgets: [{ id: 'a', type: 'TEXT' }] }, null, 2)

function source() {
  return screen.getByRole('textbox') as HTMLTextAreaElement
}

describe('JsonEditorPanel', () => {
  it('saves the latest draft only after it validates', async () => {
    const onSave = vi.fn()
    render(<JsonEditorPanel value={saved} onSave={onSave} />)

    fireEvent.change(source(), { target: { value: '{"widgets": [{"id": "a", "type": "TEXT", "width": 0}]}' } })
    fireEvent.click(screen.getByRole('button', { name: /lưu & áp dụng/i }))
    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('widgets[0].width')

    fireEvent.change(source(), { target: { value: '{"widgets": [{"id": "a", "type": "TEXT", "width": 5}]}' } })
    fireEvent.click(screen.getByRole('button', { name: /lưu & áp dụng/i }))
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledTimes(1))
    expect(onSave.mock.calls[0][0].document).toEqual({ widgets: [{ id: 'a', type: 'TEXT', width: 5 }] })
  })

  it('reports a syntax error with its line', () => {
    const onSave = vi.fn()
    render(<JsonEditorPanel value={saved} onSave={onSave} />)

    fireEvent.change(source(), { target: { value: '{\n  "widgets": [\n    oops\n  ]\n}' } })
    fireEvent.click(screen.getByRole('button', { name: /lưu & áp dụng/i }))

    expect(screen.getByRole('alert')).toHaveTextContent(/dòng 3/)
    expect(onSave).not.toHaveBeenCalled()
  })

  it('keeps the draft when the saved value changes and offers the latest one', () => {
    const { rerender } = render(<JsonEditorPanel value={saved} onSave={vi.fn()} />)
    const draft = saved.replace('Main', 'Draft')
    fireEvent.change(source(), { target: { value: draft } })

    const newer = saved.replace('Main', 'Remote')
    rerender(<JsonEditorPanel value={newer} onSave={vi.fn()} />)
    expect(source().value).toBe(draft)
    expect(screen.getByText(/thay đổi từ nơi khác/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /tải bản mới nhất/i }))
    expect(source().value).toBe(newer)
  })
})
