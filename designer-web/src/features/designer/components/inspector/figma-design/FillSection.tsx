import { useTranslation } from 'react-i18next'
import { InspectorSection } from '../../InspectorSection'
import { ColorControl } from '../InspectorControls'
import { FillLayersEditor } from './FillLayersEditor'
import type { FillSectionProps } from './figma-design.types'

/** `config.background` (bottom colour) and `config.fills` (paint layers), painted by the widget frame. */
export function FillSection(props: FillSectionProps) {
  const { t } = useTranslation()
  return (
    <InspectorSection id="design.fill" title={t('designer.inspector.groups.fill')}>
      <div className="flex min-w-0 flex-col gap-3">
        <FillField {...props} />
        <FillLayersEditor {...props} />
      </div>
    </InspectorSection>
  )
}

/** Fill colour field, without the section around it. */
export function FillField({ widget, onConfigChange, unsetColor = 'transparent' }: FillSectionProps) {
  const { t } = useTranslation()
  const background = typeof widget.config.background === 'string' ? widget.config.background : undefined
  return (
    <ColorControl
      alpha
      label={t('designer.inspector.fields.fill')}
      value={background}
      fallback={unsetColor}
      onChange={(color) => onConfigChange({ background: color })}
      onClear={() => onConfigChange({ background: undefined })}
    />
  )
}
