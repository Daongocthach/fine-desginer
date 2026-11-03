import { useTranslation } from 'react-i18next'
import { resolveTextStyle } from '@/features/widgets/utils/text-style.utils'
import { InspectorSection } from '../../InspectorSection'
import { ColorControl, FontSizeControl, ToggleControl } from '../InspectorControls'
import { INSPECTOR_PAIR_CLASS } from '../inspector-styles'
import { FontFamilySelect, FontWeightSelect } from './FontSelects'
import type { TypographySectionProps } from './figma-design.types'
import { textDecorationValue } from './figma-design.utils'
import { TextDecorationToggles } from './TextDecorationToggles'
import { TextAlignRow, TextSpacingPair } from './TextFields'

/** `full` typography of a text box: family, weight, size, spacing, alignment, decoration. */
export function FullTypography({
  config,
  fallback,
  onConfigChange,
  id = 'design.typography',
  title,
  hideAlign = false,
  presets,
}: TypographySectionProps) {
  const { t } = useTranslation()
  const style = resolveTextStyle(config, fallback)
  return (
    <InspectorSection id={id} title={title ?? t('designer.properties.typography')}>
      <FontFamilySelect value={style.fontFamily} onChange={(fontFamily) => onConfigChange({ fontFamily })} />
      <div className={INSPECTOR_PAIR_CLASS}>
        <FontWeightSelect value={style.fontWeight} onChange={(fontWeight) => onConfigChange({ fontWeight })} />
        <FontSizeControl
          label={t('designer.properties.fontSize')}
          value={style.fontSize}
          min={1}
          max={400}
          onChange={(fontSize) => onConfigChange({ fontSize })}
        />
      </div>

      <TextAlignRow style={style} onConfigChange={onConfigChange} hideAlign={hideAlign} />

      <ColorControl
        alpha
        label={t('designer.properties.textColor')}
        value={typeof config.color === 'string' ? config.color : undefined}
        fallback={fallback?.color ?? '#0F172A'}
        onChange={(color) => onConfigChange({ color })}
        onClear={() => onConfigChange({ color: undefined })}
      />

      <TextDecorationToggles
        italic={style.italic}
        onItalicChange={(italic) => onConfigChange({ fontStyle: italic ? 'italic' : 'normal' })}
        underline={style.underline}
        onUnderlineChange={(underline) =>
          onConfigChange({ textDecoration: textDecorationValue(underline, style.strikethrough), underline })
        }
        strikethrough={style.strikethrough}
        onStrikethroughChange={(strikethrough) =>
          onConfigChange({ textDecoration: textDecorationValue(style.underline, strikethrough), strikethrough })
        }
      />
      <InspectorSection
        id={`${id}.advanced`}
        title={t('designer.inspector.groups.advanced')}
        level="nested"
        defaultOpen={false}
      >
        {presets}
        <TextSpacingPair style={style} onConfigChange={onConfigChange} />

        <div className={INSPECTOR_PAIR_CLASS}>
          <ToggleControl
            label={t('designer.inspector.fields.wrap')}
            value={style.wrap}
            onChange={(wrap) => onConfigChange({ wrap })}
          />
          <ToggleControl
            label={t('designer.inspector.fields.ellipsis')}
            value={style.ellipsis}
            onChange={(ellipsis) => onConfigChange({ textOverflow: ellipsis ? 'ellipsis' : 'clip' })}
          />
        </div>
      </InspectorSection>
    </InspectorSection>
  )
}
