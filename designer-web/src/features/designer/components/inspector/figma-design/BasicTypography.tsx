import { useTranslation } from 'react-i18next'
import { configNumber, configString } from '../../../utils/inspector.utils'
import { InspectorSection } from '../../InspectorSection'
import { AlignCenterHIcon, AlignLeftIcon, AlignRightIcon } from '../FigmaInspectorIcons'
import { ColorControl, FontSizeControl, SegmentedControl } from '../InspectorControls'
import { INSPECTOR_PAIR_CLASS } from '../inspector-styles'
import { FontFamilySelect, FontWeightSelect } from './FontSelects'
import type { TypographySectionProps } from './figma-design.types'
import { TextDecorationToggles } from './TextDecorationToggles'

/** `basic` typography: family, weight, size, colour, optional alignment, italic. */
export function BasicTypography({
  config,
  onConfigChange,
  id = 'design.typography',
  title,
  colorKey = 'textColor',
  colorFallback = '#0f172a',
  sizeFallback = 14,
  align = false,
}: TypographySectionProps) {
  const { t } = useTranslation()
  return (
    <InspectorSection id={id} title={title ?? t('designer.properties.typography')}>
      <FontFamilySelect
        value={configString(config, 'fontFamily')}
        onChange={(fontFamily) => onConfigChange({ fontFamily: fontFamily || undefined })}
      />
      <div className={INSPECTOR_PAIR_CLASS}>
        <FontWeightSelect
          value={configNumber(config, 'fontWeight', 400)}
          onChange={(fontWeight) => onConfigChange({ fontWeight })}
        />
        <FontSizeControl
          label={t('designer.properties.fontSize')}
          value={configNumber(config, 'fontSize', sizeFallback)}
          onChange={(fontSize) => onConfigChange({ fontSize })}
        />
      </div>
      <ColorControl
        label={t('designer.properties.textColor')}
        value={typeof config[colorKey] === 'string' ? (config[colorKey] as string) : undefined}
        fallback={colorFallback}
        onChange={(color) => onConfigChange({ [colorKey]: color })}
        onClear={() => onConfigChange({ [colorKey]: undefined })}
      />
      {align && (
        <SegmentedControl
          label={t('designer.properties.textAlign')}
          value={configString(config, 'align', 'center')}
          options={[
            { value: 'left', label: t('designer.properties.alignLeft'), icon: <AlignLeftIcon /> },
            { value: 'center', label: t('designer.properties.alignCenter'), icon: <AlignCenterHIcon /> },
            { value: 'right', label: t('designer.properties.alignRight'), icon: <AlignRightIcon /> },
          ]}
          onChange={(next) => onConfigChange({ align: next })}
        />
      )}
      <TextDecorationToggles
        italic={config.fontStyle === 'italic'}
        onItalicChange={(italic) => onConfigChange({ fontStyle: italic ? 'italic' : 'normal' })}
      />
    </InspectorSection>
  )
}
