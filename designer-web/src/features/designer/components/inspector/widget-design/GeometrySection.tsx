import { Toggle } from '@/common/components/ui/toggle'
import { Link2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { DesignerWidget, WidgetPatch } from '@/features/widgets/types'
import { usePositionSection } from '../../../hooks/usePositionSection'
import { useRatioLockedSize } from '../../../hooks/useRatioLockedSize'
import { FigmaNumberField } from '../../FigmaField'
import { InspectorFlatSection } from '../../InspectorSection'
import { INSPECTOR_LABEL_CLASS, INSPECTOR_PAIR_CLASS } from '../inspector-styles'

/** W/H then X/Y, each pair under one label. X/Y are read-only while locked or placed by auto layout. */
export function GeometrySection({
  widget,
  widgets,
  onChange,
  extra,
  ratioLock = false,
}: {
  widget: DesignerWidget
  widgets: DesignerWidget[]
  onChange: (patch: WidgetPatch) => void
  ratioLock?: boolean
  extra?: ReactNode
}) {
  const { t } = useTranslation()
  const { fixed } = usePositionSection(widget, widgets, onChange)
  const { setWidth, setHeight, ratioLocked, toggleRatioLocked } = useRatioLockedSize(widget, onChange)
  return (
    <InspectorFlatSection title={t('designer.inspector.groups.textGeometry')}>
      <div>
        <span className={INSPECTOR_LABEL_CLASS}>{t('designer.properties.dimensions')}</span>
        <div className={INSPECTOR_PAIR_CLASS}>
          <FigmaNumberField
            prefix="W"
            ariaLabel={t('designer.properties.width')}
            value={widget.width}
            min={1}
            unit="px"
            onChange={setWidth}
          />
          <FigmaNumberField
            prefix="H"
            ariaLabel={t('designer.properties.height')}
            value={widget.height}
            min={1}
            unit="px"
            onChange={setHeight}
          />
        </div>
      </div>
      <div>
        <span className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.groups.position')}</span>
        <div className={INSPECTOR_PAIR_CLASS}>
          <FigmaNumberField
            prefix="X"
            ariaLabel={t('designer.properties.positionX')}
            value={widget.x}
            step={0.1}
            unit="px"
            disabled={fixed}
            onChange={(x) => onChange({ x })}
          />
          <FigmaNumberField
            prefix="Y"
            ariaLabel={t('designer.properties.positionY')}
            value={widget.y}
            step={0.1}
            unit="px"
            disabled={fixed}
            onChange={(y) => onChange({ y })}
          />
        </div>
      </div>
      {ratioLock && (
        <Toggle
          size="xs"
          pressed={ratioLocked}
          onPressedChange={toggleRatioLocked}
          aria-label={t('designer.properties.lockRatio')}
        >
          <Link2 size={13} />
        </Toggle>
      )}
      {extra}
    </InspectorFlatSection>
  )
}
