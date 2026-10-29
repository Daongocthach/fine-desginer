import { useState } from 'react'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import { iconSetOf, type IconSet } from '@/features/widgets/utils/scada-symbols.utils'
import { dialInsertDefaults } from '@/features/widgets/utils/scada-dial.utils'
import { pipeInsertDefaults, pipeShapeOf, replacePipeShape } from '@/features/widgets/utils/flex-pipe.utils'
import { PIPE_KEYS } from '@/features/widgets/constants/flex-pipe.constants'
import { replaceScadaSymbol } from '@/features/widgets/utils/scada-defaults.utils'
import type { IconPickerSelection } from '../components/IconPickerDialog'
import { pipeLook } from '../utils/widget-design.utils'

/** Open state of the symbol picker of an ICON widget and how a picked symbol replaces the current one. */
export function useIconSymbolPicker(
  widget: DesignerWidget,
  onChange: (patch: WidgetPatch) => void,
  onConfigChange: (patch: WidgetConfig) => void,
) {
  const config = widget.config
  const iconSet = iconSetOf(config)
  const [picker, setPicker] = useState<IconSet | null>(null)
  const pipe = iconSet === 'pipe'
  const gauge = iconSet === 'gauge'
  const pipeShape = pipeShapeOf(config[PIPE_KEYS.shape])
  const openPicker = (source: IconSet) => setPicker(source === 'svg' ? 'scada' : source)
  const closePicker = () => setPicker(null)
  const selectSymbol = (selection: IconPickerSelection) => {
    if (selection.iconSet === 'gauge') {
      // Same width; the height follows the proportions of the dial (round or semicircle).
      const defaults = dialInsertDefaults(selection.style, widget.width)
      onChange({
        height: defaults.size.height,
        config: gauge ? { ...config, gaugeStyle: selection.style } : { ...config, ...defaults.config },
      })
    } else if (selection.iconSet === 'pipe') {
      const next = pipeShapeOf(selection.shape)
      if (pipe && next.kind === pipeShape.kind) {
        // Same kind of fitting: the frame stays, only the shape and the look change.
        onConfigChange({ ...replacePipeShape(config, selection.shape), ...selection.config })
      } else {
        // Another kind (or another icon set): the frame takes the proportions of the new shape.
        const defaults = pipeInsertDefaults(selection.shape, selection.config)
        onChange({
          ...defaults.size,
          config: { ...replacePipeShape(config, selection.shape), ...defaults.config, ...pipeLook(config, pipe) },
        })
      }
    } else if (selection.iconSet === 'scada') {
      // Colors and resize settings stay only where the new symbol supports them (see replaceScadaSymbol).
      const replaced = replaceScadaSymbol(widget, selection.symbol)
      onChange({ ...replaced.frame, config: replaced.config })
    } else {
      onConfigChange({ iconSet: 'lucide', icon: selection.icon, ...selection.config })
    }
  }
  return { picker, openPicker, closePicker, selectSymbol }
}
