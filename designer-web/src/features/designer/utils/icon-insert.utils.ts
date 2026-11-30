import type { TFunction } from 'i18next'
import { pipeInsertDefaults } from '@/features/widgets/utils/flex-pipe.utils'
import { dialInsertDefaults } from '@/features/widgets/utils/scada-dial.utils'
import { scadaInsertDefaults } from '@/features/widgets/utils/scada-defaults.utils'
import type { IconPickerSelection } from '../components/IconPickerDialog'
import type { DesignerPaletteItem } from '../constants/palette.constants'

/** The ICON widget to insert for a choice made in the icon picker. */
export function iconSelectionToPaletteItem(selection: IconPickerSelection, t: TFunction): DesignerPaletteItem {
  if (selection.iconSet === 'gauge') {
    const defaults = dialInsertDefaults(selection.style)
    return {
      type: 'ICON',
      label: t('designer.palette.items.SCADA_ICONS'),
      defaultSize: defaults.size,
      defaultConfig: defaults.config,
    }
  }
  if (selection.iconSet === 'pipe') {
    return {
      type: 'ICON',
      label: t('designer.palette.items.PIPE_ICONS'),
      defaultSize: pipeInsertDefaults(selection.shape).size,
      defaultConfig: pipeInsertDefaults(selection.shape, selection.config).config,
    }
  }
  if (selection.iconSet === 'scada') {
    const defaults = scadaInsertDefaults(selection.symbol)
    return {
      type: 'ICON',
      label: t('designer.palette.items.SCADA_ICONS'),
      defaultSize: defaults.size,
      defaultConfig: defaults.config,
    }
  }
  const side = Math.max(selection.config.size, 48)
  return {
    type: 'ICON',
    label: t('designer.palette.items.LUCIDE_ICONS'),
    defaultSize: { width: side, height: side },
    defaultConfig: { iconSet: 'lucide', icon: selection.icon, ...selection.config },
  }
}
