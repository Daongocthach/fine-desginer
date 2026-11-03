import { useTranslation } from 'react-i18next'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { FigmaNumberField } from '../../FigmaField'
import { configNumber, configString } from '../../../utils/inspector.utils'
import { InspectorSection } from '../../InspectorSection'
import { StrokeWidthIcon } from '../FigmaInspectorIcons'
import { ColorControl } from '../InspectorControls'
import { INSPECTOR_FIELD_CLASS, INSPECTOR_LABEL_CLASS, INSPECTOR_PAIR_CLASS } from '../inspector-styles'
import { BORDER_STYLES } from './figma-design.constants'
import type { StrokeSectionProps } from './figma-design.types'

export function StrokeSection(props: StrokeSectionProps) {
  const { t } = useTranslation()
  const config = props.widget.config
  const borderColor = typeof config.borderColor === 'string' ? config.borderColor : undefined
  const borderWidth = configNumber(config, 'borderWidth', borderColor ? 1 : 0)
  return (
    <InspectorSection
      id="design.stroke"
      title={t('designer.inspector.groups.stroke')}
      defaultOpen={borderWidth > 0 && config.strokeHidden !== true}
    >
      <StrokeFields {...props} />
    </InspectorSection>
  )
}

/** Border colour, width and style, without the section around them. */
export function StrokeFields({ widget, onConfigChange }: StrokeSectionProps) {
  const { t } = useTranslation()
  const config = widget.config
  const borderColor = typeof config.borderColor === 'string' ? config.borderColor : undefined
  const borderWidth = configNumber(config, 'borderWidth', borderColor ? 1 : 0)
  const borderStyle = configString(config, 'borderStyle', 'solid')
  const styleLabel = t('designer.inspector.fields.borderStyle')
  return (
    <>
      <ColorControl
        alpha
        label={t('designer.inspector.fields.border')}
        value={borderColor}
        fallback="#CBD5E1"
        onChange={(color) => onConfigChange({ borderColor: color, borderWidth: borderWidth || 1, strokeHidden: false })}
        onClear={() => onConfigChange({ borderColor: undefined, borderWidth: undefined, borderStyle: undefined })}
      />
      <div className={INSPECTOR_PAIR_CLASS}>
        <div>
          <span className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.fields.strokeWidth')}</span>
          <FigmaNumberField
            prefix={<StrokeWidthIcon />}
            ariaLabel={t('designer.inspector.fields.strokeWidth')}
            value={borderWidth}
            min={0}
            max={50}
            unit="px"
            onChange={(next) =>
              onConfigChange({ borderWidth: next, ...(next > 0 && !borderColor ? { borderColor: '#CBD5E1' } : {}) })
            }
          />
        </div>
        <div>
          <span className={INSPECTOR_LABEL_CLASS}>{styleLabel}</span>
          <Select value={borderStyle} onValueChange={(value) => onConfigChange({ borderStyle: value })}>
            <SelectTrigger aria-label={styleLabel} className={INSPECTOR_FIELD_CLASS}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="text-xs">
              {BORDER_STYLES.map((item) => (
                <SelectItem key={item} value={item}>
                  {t(`designer.inspector.borderStyles.${item}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </>
  )
}
