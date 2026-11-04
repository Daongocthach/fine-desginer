import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { WidgetConfig } from '@/features/widgets/types'
import type { TextAlign, TextStyle, TextVerticalAlign } from '@/features/widgets/utils/text-style.utils'
import { FigmaNumberField } from '../../FigmaField'
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
} from 'lucide-react'
import { SegmentedControl, SelectControl } from '../InspectorControls'
import { INSPECTOR_LABEL_CLASS, INSPECTOR_PAIR_CLASS } from '../inspector-styles'

interface TextFieldProps {
  style: TextStyle
  onConfigChange: (patch: WidgetConfig) => void
}

/** Horizontal and vertical alignment of a text box under one label. */
export function TextAlignRow({
  style,
  onConfigChange,
  hideAlign = false,
  separateLabels = false,
}: TextFieldProps & { hideAlign?: boolean; separateLabels?: boolean }) {
  const { t } = useTranslation()
  const alignOptions: Array<{ value: TextAlign; label: string; icon: ReactNode }> = [
    { value: 'left', label: t('designer.properties.alignLeft'), icon: <AlignLeft size={16} aria-hidden="true" /> },
    {
      value: 'center',
      label: t('designer.properties.alignCenter'),
      icon: <AlignCenter size={16} aria-hidden="true" />,
    },
    { value: 'right', label: t('designer.properties.alignRight'), icon: <AlignRight size={16} aria-hidden="true" /> },
  ]
  const verticalOptions: Array<{ value: TextVerticalAlign; label: string; icon: ReactNode }> = [
    {
      value: 'top',
      label: t('designer.properties.alignTop'),
      icon: <AlignVerticalJustifyStart size={16} aria-hidden="true" />,
    },
    {
      value: 'middle',
      label: t('designer.properties.alignCenterVertical'),
      icon: <AlignVerticalJustifyCenter size={16} aria-hidden="true" />,
    },
    {
      value: 'bottom',
      label: t('designer.properties.alignBottom'),
      icon: <AlignVerticalJustifyEnd size={16} aria-hidden="true" />,
    },
  ]
  return (
    <div>
      {!separateLabels && <span className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.fields.textAlign')}</span>}
      <div
        className={
          separateLabels
            ? INSPECTOR_PAIR_CLASS
            : 'flex min-w-0 items-center gap-2 rounded-lg border border-input/80 bg-field/70 p-1'
        }
      >
        {!hideAlign && (
          <SegmentedControl
            label={t('designer.properties.textAlign')}
            value={style.align}
            options={alignOptions}
            hideLabel={!separateLabels}
            onChange={(align) => onConfigChange({ align })}
          />
        )}
        <SegmentedControl
          label={t('designer.inspector.fields.verticalAlign')}
          value={style.verticalAlign}
          options={verticalOptions}
          hideLabel={!separateLabels}
          onChange={(verticalAlign) => onConfigChange({ verticalAlign })}
        />
      </div>
    </div>
  )
}

/** Line height (%) and letter spacing (px) side by side. */
export function TextSpacingPair({ style, onConfigChange }: TextFieldProps) {
  const { t } = useTranslation()
  return (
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
          presets={[-2, -1, 0, 0.5, 1, 2, 4, 8, 12]}
          min={-20}
          max={100}
          step={0.5}
          unit="px"
          onChange={(letterSpacing) => onConfigChange({ letterSpacing })}
        />
      </div>
    </div>
  )
}

type TextOverflowMode = 'wrap' | 'ellipsis' | 'clip' | 'shrink'

/** What a text too long for its box does: wrap to the next line, end with "…", get cut, or shrink font size. */
export function TextOverflowSelect({ style, onConfigChange }: TextFieldProps) {
  const { t } = useTranslation()
  const value: TextOverflowMode = style.shrinkToFit
    ? 'shrink'
    : style.wrap
      ? 'wrap'
      : style.ellipsis
        ? 'ellipsis'
        : 'clip'
  return (
    <SelectControl<TextOverflowMode>
      label={t('designer.inspector.fields.overflowMode')}
      value={value}
      options={[
        { value: 'wrap', label: t('designer.inspector.fields.overflowWrap') },
        { value: 'ellipsis', label: t('designer.inspector.fields.overflowEllipsis') },
        { value: 'clip', label: t('designer.inspector.fields.overflowClip') },
        { value: 'shrink', label: t('designer.inspector.fields.overflowShrink') },
      ]}
      onChange={(mode) =>
        onConfigChange({
          wrap: mode === 'wrap',
          textOverflow: mode === 'shrink' ? 'shrink' : mode === 'ellipsis' ? 'ellipsis' : 'clip',
          shrinkToFit: mode === 'shrink',
        })
      }
    />
  )
}
