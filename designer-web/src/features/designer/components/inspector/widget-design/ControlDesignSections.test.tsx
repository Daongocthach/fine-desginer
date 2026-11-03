import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget } from '@/features/widgets/types'
import { ButtonDesign } from './ButtonDesign'
import { InputDesign } from './InputDesign'
import { SelectionControlDesign } from './SelectionControlDesign'
import { SwitchDesign } from './SwitchDesign'
import { ProgressDesign } from './ProgressDesign'
import { DateTimeDesign } from './DateTimeDesign'

vi.mock('../InlineTagBinding', () => ({ InlineTagBinding: () => null }))
vi.mock('../../WidgetActionsPanel', () => ({ WidgetActionsPanel: () => null }))

const cases = [
  ['BUTTON', ButtonDesign],
  ['PUSH_BUTTON', ButtonDesign],
  ['INPUT', InputDesign],
  ['SELECT', InputDesign],
  ['RADIO', SelectionControlDesign],
  ['CHECKBOX', SelectionControlDesign],
  ['SWITCH', SwitchDesign],
  ['PROGRESS', ProgressDesign],
  ['DATE_TIME', DateTimeDesign],
] as const

describe('control Design sections', () => {
  it.each(cases)(
    '%s keeps geometry visible and advanced controls reachable without duplicate coordinates',
    (type, Design) => {
      const widget = {
        id: 'control',
        name: 'Control',
        type,
        x: 5,
        y: 10,
        width: 100,
        height: 30,
        rotation: 0,
        zIndex: 0,
        visible: true,
        locked: false,
        config: {},
      } as DesignerWidget
      const onChange = vi.fn()
      const onConfigChange = vi.fn()
      renderWithProviders(
        <Design widget={widget} widgets={[widget]} onChange={onChange} onConfigChange={onConfigChange} />,
      )
      expect(screen.getByRole('button', { name: 'Nâng cao' })).toHaveAttribute('aria-expanded', 'false')
      expect(screen.queryByLabelText('Lật ngang')).not.toBeInTheDocument()
      fireEvent.change(screen.getByLabelText('X'), { target: { value: '25' } })
      expect(onChange).toHaveBeenLastCalledWith({ x: 25 })
      fireEvent.click(screen.getByRole('button', { name: 'Nâng cao' }))
      expect(screen.getAllByLabelText('X')).toHaveLength(1)
      expect(screen.getAllByLabelText('Chiều rộng')).toHaveLength(1)
      fireEvent.click(screen.getByLabelText('Lật ngang'))
      expect(onConfigChange).toHaveBeenLastCalledWith({ flipX: true })
      fireEvent.click(screen.getByLabelText('Khóa tỷ lệ'))
      fireEvent.change(screen.getByLabelText('Chiều rộng'), { target: { value: '200' } })
      expect(onChange).toHaveBeenLastCalledWith({ width: 200, height: 60 })
    },
  )
})
