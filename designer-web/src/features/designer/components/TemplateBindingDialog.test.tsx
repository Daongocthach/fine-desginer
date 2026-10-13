import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/render'
import { TemplateBindingDialog } from './TemplateBindingDialog'

const tags = [
  { id: 't1', name: 'P101_Running', dataType: 'BOOLEAN' },
  { id: 't2', name: 'P101_Speed', dataType: 'FLOAT' },
  { id: 't5', name: 'P102_Running', dataType: 'BOOLEAN' },
  { id: 't6', name: 'P102_Speed', dataType: 'FLOAT' },
]
const request = {
  name: 'Pump unit',
  slotPrefix: '',
  slots: [
    { key: 'Running', label: 'Pump · State', suffix: 'Running' },
    { key: 'Speed', label: 'Pump · Speed', suffix: 'Speed' },
  ],
}

describe('TemplateBindingDialog', () => {
  it('binds every slot from the chosen prefix', () => {
    const onConfirm = vi.fn()
    renderWithProviders(
      <TemplateBindingDialog request={request} tags={tags} onCancel={() => {}} onConfirm={onConfirm} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /P102_/ }))
    fireEvent.click(screen.getByRole('button', { name: /Chèn & gán tag|Insert & bind/ }))
    expect(onConfirm).toHaveBeenCalledWith({ Running: 't5', Speed: 't6' })
  })

  it('leaves unmatched slots empty and can insert without tags', () => {
    const onConfirm = vi.fn()
    renderWithProviders(
      <TemplateBindingDialog request={request} tags={tags} onCancel={() => {}} onConfirm={onConfirm} />,
    )
    fireEvent.change(screen.getByRole('textbox', { name: /Tiền tố tag|Tag prefix/ }), { target: { value: 'P9_' } })
    fireEvent.click(screen.getByRole('button', { name: /Chèn & gán tag|Insert & bind/ }))
    expect(onConfirm).toHaveBeenLastCalledWith({ Running: '', Speed: '' })
    fireEvent.click(screen.getByRole('button', { name: /Chèn không gán tag|Insert without tags/ }))
    expect(onConfirm).toHaveBeenLastCalledWith(null)
  })
})
