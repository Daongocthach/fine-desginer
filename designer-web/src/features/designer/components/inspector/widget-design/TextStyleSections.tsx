import { useTranslation } from 'react-i18next'
import type { WidgetConfig } from '@/features/widgets/types'
import { resolveTextStyle } from '@/features/widgets/utils/text-style.utils'
import { InspectorFlatSection } from '../../InspectorSection'
import { ColorControl, FontSizeControl } from '../InspectorControls'
import { INSPECTOR_PAIR_CLASS } from '../inspector-styles'
import { FontFamilySelect, FontWeightSelect } from '../figma-design/FontSelects'
import { textDecorationValue } from '../figma-design/figma-design.utils'
import { TextDecorationToggles } from '../figma-design/TextDecorationToggles'
import { TextAlignRow, TextOverflowSelect, TextSpacingPair } from '../figma-design/TextFields'

export interface TextStyleSectionsProps {
  config: WidgetConfig
  onConfigChange: (patch: WidgetConfig) => void
  colorKey?: string
  colorFallback?: string
  sizeFallback?: number
  paragraph?: boolean
  overflow?: boolean
  decoration?: boolean
}

/** Flat typography and optional paragraph controls, matching the TEXT inspector. */
export function TextStyleSections({
  config,
  onConfigChange,
  colorKey = 'color',
  colorFallback = '#0F172A',
  sizeFallback = 16,
  paragraph = true,
  overflow = true,
  decoration = true,
}: TextStyleSectionsProps) {
  const { t } = useTranslation()
  const style = resolveTextStyle({ ...config, color: config[colorKey] }, { fontSize: sizeFallback })
  return (
    <>
      <InspectorFlatSection title={t('designer.properties.typography')}>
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
        {paragraph && <TextSpacingPair style={style} onConfigChange={onConfigChange} />}
        <ColorControl
          alpha
          label={t('designer.properties.textColor')}
          value={style.color}
          fallback={colorFallback}
          onChange={(color) => onConfigChange({ [colorKey]: color })}
          onClear={() => onConfigChange({ [colorKey]: undefined })}
        />
        {decoration && (
          <TextDecorationToggles
            bold={style.fontWeight >= 700}
            onBoldChange={(bold) => onConfigChange({ fontWeight: bold ? 700 : 400 })}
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
        )}
      </InspectorFlatSection>
      {paragraph && (
        <InspectorFlatSection title={t('designer.inspector.groups.textParagraph')}>
          <TextAlignRow style={style} onConfigChange={onConfigChange} separateLabels />
          {overflow && <TextOverflowSelect style={style} onConfigChange={onConfigChange} />}
        </InspectorFlatSection>
      )}
    </>
  )
}
