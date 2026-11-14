import { PanelBottom, PanelLeft, PanelRight, PanelTop } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Toggle } from '@/common/components/ui/toggle'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { FigmaNumberField } from '../../FigmaField'
import { configNumber, configString } from '../../../utils/inspector.utils'
import { InspectorSection } from '../../InspectorSection'
import { StrokeWidthIcon } from '../FigmaInspectorIcons'
import { ColorControl } from '../InspectorControls'
import { INSPECTOR_FIELD_CLASS, INSPECTOR_LABEL_CLASS, INSPECTOR_PAIR_CLASS } from '../inspector-styles'
import { BORDER_STYLES } from './figma-design.constants'
import type { StrokeSectionProps } from './figma-design.types'
import type { WidgetConfig } from '@/features/widgets/types'
import type { BorderSides } from '@/features/widgets/types/frame-style.types'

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
      <BorderSidesRow config={config} onConfigChange={onConfigChange} />
    </>
  )
}

const SIDES = [
  { side: 'top', key: 'sideTop', Icon: PanelTop },
  { side: 'right', key: 'sideRight', Icon: PanelRight },
  { side: 'bottom', key: 'sideBottom', Icon: PanelBottom },
  { side: 'left', key: 'sideLeft', Icon: PanelLeft },
] as const

/** Which sides draw the border: a row of four toggles. All four on = `borderSides` unset. */
function BorderSidesRow({
  config,
  onConfigChange,
}: {
  config: WidgetConfig
  onConfigChange: StrokeSectionProps['onConfigChange']
}) {
  const { t } = useTranslation()
  const stored = isRecord(config.borderSides) ? config.borderSides : undefined
  const label = t('designer.inspector.frameStyle.borderSides')
  const setSide = (side: keyof BorderSides, on: boolean) => {
    const next: BorderSides = {
      top: stored?.top !== false,
      right: stored?.right !== false,
      bottom: stored?.bottom !== false,
      left: stored?.left !== false,
      [side]: on,
    }
    const allOn = next.top && next.right && next.bottom && next.left
    onConfigChange({ borderSides: allOn ? undefined : next })
  }
  return (
    <div className="mt-2">
      <span className={INSPECTOR_LABEL_CLASS}>{label}</span>
      <div role="group" aria-label={label} className="flex h-7 items-center gap-0.5 rounded-md bg-muted/60 p-0.5">
        {SIDES.map(({ side, key, Icon }) => {
          const sideLabel = t(`designer.inspector.frameStyle.${key}`)
          return (
            <SimpleTooltip key={side} content={sideLabel}>
              <Toggle
                aria-label={sideLabel}
                pressed={stored?.[side] !== false}
                onPressedChange={(on) => setSide(side, on)}
                className="h-6 w-8 min-w-0 px-0 text-muted-foreground shadow-none hover:bg-transparent hover:text-foreground data-[state=on]:bg-background data-[state=on]:text-primary data-[state=on]:shadow-xs data-[state=on]:hover:bg-background data-[state=on]:hover:text-primary"
              >
                <Icon size={13} aria-hidden="true" />
              </Toggle>
            </SimpleTooltip>
          )
        })}
      </div>
    </div>
  )
}

const isRecord = (value: unknown): value is Partial<BorderSides> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
