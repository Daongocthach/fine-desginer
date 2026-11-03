import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { resolveTextStyle, type TextAlign, type TextVerticalAlign } from '@/features/widgets/utils/text-style.utils'
import { FigmaNumberField } from '../../FigmaField'
import { InspectorSection } from '../../InspectorSection'
import {
  AlignBottomIcon,
  AlignCenterHIcon,
  AlignCenterVIcon,
  AlignLeftIcon,
  AlignRightIcon,
  AlignTopIcon,
} from '../FigmaInspectorIcons'
import { ColorControl, FontSizeControl, SegmentedControl, ToggleControl } from '../InspectorControls'
import { INSPECTOR_LABEL_CLASS, INSPECTOR_PAIR_CLASS } from '../inspector-styles'
import { FontFamilySelect, FontWeightSelect } from './FontSelects'
import type { TypographySectionProps } from './figma-design.types'
import { textDecorationValue } from './figma-design.utils'
import { TextDecorationToggles } from './TextDecorationToggles'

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
  const alignOptions: Array<{ value: TextAlign; label: string; icon: ReactNode }> = [
    { value: 'left', label: t('designer.properties.alignLeft'), icon: <AlignLeftIcon /> },
    { value: 'center', label: t('designer.properties.alignCenter'), icon: <AlignCenterHIcon /> },
    { value: 'right', label: t('designer.properties.alignRight'), icon: <AlignRightIcon /> },
  ]
  const verticalOptions: Array<{ value: TextVerticalAlign; label: string; icon: ReactNode }> = [
    { value: 'top', label: t('designer.properties.alignTop'), icon: <AlignTopIcon /> },
    { value: 'middle', label: t('designer.properties.alignCenterVertical'), icon: <AlignCenterVIcon /> },
    { value: 'bottom', label: t('designer.properties.alignBottom'), icon: <AlignBottomIcon /> },
  ]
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

      <div>
        <span className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.fields.textAlign')}</span>
        <div className={INSPECTOR_PAIR_CLASS}>
          {!hideAlign && (
            <SegmentedControl
              label={t('designer.properties.textAlign')}
              value={style.align}
              options={alignOptions}
              hideLabel
              onChange={(align) => onConfigChange({ align })}
            />
          )}
          <SegmentedControl
            label={t('designer.inspector.fields.verticalAlign')}
            value={style.verticalAlign}
            options={verticalOptions}
            hideLabel
            onChange={(verticalAlign) => onConfigChange({ verticalAlign })}
          />
        </div>
      </div>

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
        <div className={INSPECTOR_PAIR_CLASS}>
          <div>
            <span className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.fields.lineHeight')}</span>
            <FigmaNumberField
              ariaLabel={t('designer.inspector.fields.lineHeight')}
              value={Math.round(style.lineHeight * 100)}
              min={50}
              max={400}
              step={5}
              unit="%"
              onChange={(value) => onConfigChange({ lineHeight: value / 100 })}
            />
          </div>
          <div>
            <span className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.fields.letterSpacing')}</span>
            <FigmaNumberField
              ariaLabel={t('designer.inspector.fields.letterSpacing')}
              value={style.letterSpacing}
              min={-20}
              max={100}
              step={0.5}
              unit="px"
              onChange={(letterSpacing) => onConfigChange({ letterSpacing })}
            />
          </div>
        </div>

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
