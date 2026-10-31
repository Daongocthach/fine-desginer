import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useAutoLayoutSection } from '../../../hooks/useAutoLayoutSection'
import { useRatioLockedSize } from '../../../hooks/useRatioLockedSize'
import { readAutoLayout } from '../../../utils/auto-layout.utils'
import { InspectorSection } from '../../InspectorSection'
import { AutoLayoutFlowIcon } from '../FigmaInspectorIcons'
import { AutoLayoutAlignGapRow } from './AutoLayoutAlignGapRow'
import { AutoLayoutDirectionRow } from './AutoLayoutDirectionRow'
import { AutoLayoutPaddingRow } from './AutoLayoutPaddingRow'
import { AutoLayoutResizingRow } from './AutoLayoutResizingRow'
import { AUTO_LAYOUT_ENABLE_DEFAULT } from './figma-design.constants'
import type { AutoLayoutSectionProps } from './figma-design.types'

export function AutoLayoutSection({ widget, onChange, onConfigChange }: AutoLayoutSectionProps) {
  const { t } = useTranslation()
  const layout = useAutoLayoutSection(widget, onConfigChange)
  const size = useRatioLockedSize(widget, onChange)

  // Without `config.autoLayout` the children are placed freely: offer to turn it on instead of
  // showing settings that are not applied.
  if (!readAutoLayout(widget.config)) {
    return (
      <InspectorSection id="design.autoLayout" title={t('designer.inspector.groups.autoLayout')}>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full gap-1.5"
          onClick={() => onConfigChange({ autoLayout: { ...AUTO_LAYOUT_ENABLE_DEFAULT } })}
        >
          <AutoLayoutFlowIcon />
          {t('designer.autoLayout.enable')}
        </Button>
      </InspectorSection>
    )
  }

  return (
    <InspectorSection
      id="design.autoLayout"
      title={t('designer.inspector.groups.autoLayout')}
      action={
        <SimpleTooltip content={t('designer.autoLayout.disable')}>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => onConfigChange({ autoLayout: undefined })}
            aria-label={t('designer.autoLayout.disable')}
            className="h-6 w-6 text-muted-foreground"
          >
            <X size={13} />
          </Button>
        </SimpleTooltip>
      }
    >
      <AutoLayoutDirectionRow
        mode={layout.mode}
        direction={layout.direction}
        wrap={layout.wrap}
        setLayout={layout.setLayout}
      />
      <AutoLayoutResizingRow
        width={widget.width}
        height={widget.height}
        setWidth={size.setWidth}
        setHeight={size.setHeight}
        widthMode={layout.widthMode}
        heightMode={layout.heightMode}
        setSizeMode={layout.setSizeMode}
        ratioLocked={size.ratioLocked}
        toggleRatioLocked={size.toggleRatioLocked}
      />
      <AutoLayoutAlignGapRow
        currentRow={layout.currentRow}
        currentCol={layout.currentCol}
        onMatrixSelect={layout.handleMatrixSelect}
        gap={layout.gap}
        onGapChange={(val) => layout.setLayout({ gap: val })}
      />
      <AutoLayoutPaddingRow
        padding={layout.padding}
        setLayout={layout.setLayout}
        individualPadding={layout.individualPadding}
        setIndividualPadding={layout.setIndividualPadding}
      />
    </InspectorSection>
  )
}
