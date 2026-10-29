import { useState } from 'react'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'
import { AUTO_LAYOUT_DISPLAY_DEFAULT } from '../components/inspector/figma-design/figma-design.constants'
import { alignToMatrixCell, matrixCellToAlign } from '../components/inspector/figma-design/figma-design.utils'
import type { AutoLayoutConfig, LayoutItemConfig, LayoutSizeMode } from '../types/auto-layout.types'
import { resolvePadding } from '../utils/auto-layout.utils'

/** Auto-layout settings of a container and the handlers that patch `config.autoLayout` / `config.layoutItem`. */
export function useAutoLayoutSection(widget: DesignerWidget, onConfigChange: (patch: WidgetConfig) => void) {
  const config = widget.config
  const layout = (config.autoLayout as AutoLayoutConfig | null) || AUTO_LAYOUT_DISPLAY_DEFAULT

  const setLayout = (patch: Partial<AutoLayoutConfig>) => {
    onConfigChange({ autoLayout: { ...layout, ...patch } })
  }

  const [individualPadding, setIndividualPadding] = useState(false)

  const layoutItem = (config.layoutItem as LayoutItemConfig | undefined) || {}
  const setSizeMode = (axis: 'width' | 'height', val: LayoutSizeMode) => {
    onConfigChange({ layoutItem: { ...layoutItem, [axis]: val } })
  }

  const handleMatrixSelect = (row: number, col: number) => setLayout(matrixCellToAlign(row, col))
  const { row: currentRow, col: currentCol } = alignToMatrixCell(layout.align, layout.justify)

  return {
    setLayout,
    direction: layout.direction || 'row',
    mode: layout.mode || 'flex',
    wrap: layout.wrap || false,
    gap: layout.gap ?? 0,
    padding: resolvePadding(layout.padding),
    individualPadding,
    setIndividualPadding,
    widthMode: layoutItem.width || 'fill',
    heightMode: layoutItem.height || 'fill',
    setSizeMode,
    handleMatrixSelect,
    currentRow,
    currentCol,
  }
}
