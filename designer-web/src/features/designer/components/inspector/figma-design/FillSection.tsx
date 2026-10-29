import { useTranslation } from 'react-i18next'
import { InspectorSection } from '../../InspectorSection'
import { ColorControl } from '../InspectorControls'
import type { FillSectionProps } from './figma-design.types'

/** `config.background`, painted once by the widget frame (`WidgetRenderer`). */
export function FillSection({ widget, onConfigChange, unsetColor = 'transparent' }: FillSectionProps) {
  const { t } = useTranslation()
  const background = typeof widget.config.background === 'string' ? widget.config.background : undefined
  return (
    <InspectorSection id="design.fill" title={t('designer.inspector.groups.fill')}>
      <ColorControl
        alpha
        label={t('designer.inspector.fields.fill')}
        value={background}
        fallback={unsetColor}
        onChange={(color) => onConfigChange({ background: color })}
        onClear={() => onConfigChange({ background: undefined })}
      />
    </InspectorSection>
  )
}
