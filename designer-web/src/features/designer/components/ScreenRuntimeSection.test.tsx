import { beforeAll, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/test/render'
import { ScreenRuntimeSection } from './ScreenRuntimeSection'

vi.mock('@/features/screens/hooks', () => ({ useProjectScreens: () => ({ data: [] }) }))
beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.setPointerCapture ??= () => undefined
  Element.prototype.releasePointerCapture ??= () => undefined
  Element.prototype.scrollIntoView ??= () => undefined
})

it('lets the designer change the HMI theme while preserving other settings', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  renderWithProviders(
    <ScreenRuntimeSection config={{ masterScreenId: 'header', scaleMode: 'stretch' }} onChange={onChange} />,
  )
  expect(screen.getByRole('combobox', { name: 'Giao diện' })).toHaveTextContent('Theo dự án')
  await user.click(screen.getByRole('combobox', { name: 'Giao diện' }))
  await user.click(screen.getByRole('option', { name: 'Tối' }))
  expect(onChange).toHaveBeenCalledWith({ theme: 'dark', masterScreenId: 'header', scaleMode: 'stretch' })
})

it('lets a screen go back to the project theme', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  renderWithProviders(<ScreenRuntimeSection config={{ theme: 'dark', scaleMode: 'stretch' }} onChange={onChange} />)
  await user.click(screen.getByRole('combobox', { name: 'Giao diện' }))
  await user.click(screen.getByRole('option', { name: 'Theo dự án' }))
  expect(onChange).toHaveBeenCalledWith({ scaleMode: 'stretch' })
})
