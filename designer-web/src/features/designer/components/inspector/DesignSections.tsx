import { AlignCenter, AlignLeft, AlignRight, ArrowDownToLine, ArrowUpToLine, FoldVertical, Italic } from 'lucide-react'
import { type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import {
  INSPECTOR_FONT_FAMILIES,
  INSPECTOR_FONT_SIZES,
  INSPECTOR_FONT_WEIGHTS,
  WIDGET_SHADOW_SIZES,
} from '../../constants/inspector.constants'
import { configNumber, configString } from '../../utils/inspector.utils'
import { DimensionsSection, PositionSection } from './FigmaDesignSections'
import { FigmaIconButton, FigmaNumberField } from '../FigmaField'
import { InspectorSection } from '../InspectorSection'
import {
  ColorControl,
  CompactSelect,
  NumberControl,
  PropPair,
  PropRow,
  SegmentedControl,
  SelectControl,
} from './InspectorControls'

interface SectionProps {
  widget: DesignerWidget
  onConfigChange: (patch: WidgetConfig) => void
}

/**
 * Position (align, X/Y, rotation, flip) and size of a widget: the same shared
 * sections for every widget type, plus optional type-specific layout rows.
 */
export function LayoutSection({
  widget,
  widgets,
  onChange,
  onConfigChange,
  children,
}: SectionProps & {
  widgets: DesignerWidget[]
  onChange: (patch: WidgetPatch) => void
  /** Extra layout rows of the widget type (e.g. direction of a radio group). */
  children?: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <>
      <PositionSection widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} />
      <DimensionsSection widget={widget} onChange={onChange} onConfigChange={onConfigChange} />
      {children && (
        <InspectorSection id="design.layout.extra" title={t('designer.inspector.groups.layout')}>
          {children}
        </InspectorSection>
      )}
    </>
  )
}

export interface TypographyOptions {
  /** Config key of the text colour (`color` for TEXT, `textColor` elsewhere). */
  colorKey?: string
  colorFallback?: string
  sizeFallback?: number
  family?: boolean
  weight?: boolean
  style?: boolean
  align?: boolean
  verticalAlign?: boolean
  spacing?: boolean
}

/** Font family, size, weight, style, colour and alignment; only the requested rows are shown. */
export function TypographySection({ widget, onConfigChange, options }: SectionProps & { options: TypographyOptions }) {
  const { t } = useTranslation()
  const config = widget.config
  const colorKey = options.colorKey ?? 'textColor'
  const size = configNumber(config, 'fontSize', options.sizeFallback ?? 14)
  const sizeOptions = [...new Set([...INSPECTOR_FONT_SIZES, size])]
    .sort((a, b) => a - b)
    .map((value) => ({ value: String(value), label: String(value) }))
  return (
    <InspectorSection id="design.typography" title={t('designer.inspector.groups.typography')}>
      {options.family !== false && (
        <CompactSelect
          label={t('designer.inspector.fields.fontFamily')}
          value={configString(config, 'fontFamily')}
          options={INSPECTOR_FONT_FAMILIES.map((font) => ({
            value: font.value,
            label: font.value ? font.label : t('designer.inspector.fields.fontDefault'),
          }))}
          onChange={(fontFamily) => onConfigChange({ fontFamily: fontFamily || undefined })}
        />
      )}
      <div className="grid grid-cols-[1fr_1fr] gap-1.5">
        {options.weight !== false ? (
          <div>
            <span className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
              {t('designer.inspector.fields.fontWeight')}
            </span>
            <CompactSelect
              label={t('designer.inspector.fields.fontWeight')}
              value={String(configNumber(config, 'fontWeight', 400))}
              options={INSPECTOR_FONT_WEIGHTS.map((weight) => ({
                value: String(weight),
                label: t(`designer.inspector.fontWeights.w${weight}`),
              }))}
              onChange={(weight) => onConfigChange({ fontWeight: Number(weight) })}
            />
          </div>
        ) : (
          <span />
        )}
        <div>
          <span className="mb-1 block text-[11px] font-medium text-muted-foreground select-none">
            {t('designer.properties.fontSize')}
          </span>
          <CompactSelect
            label={t('designer.properties.fontSize')}
            value={String(size)}
            options={sizeOptions}
            onChange={(fontSize) => onConfigChange({ fontSize: Number(fontSize) })}
          />
        </div>
      </div>
      <ColorControl
        label={t('designer.properties.textColor')}
        value={configString(config, colorKey, options.colorFallback ?? '#0f172a')}
        onChange={(color) => onConfigChange({ [colorKey]: color })}
      />
      {(options.align || options.style) && (
        <div className="flex items-center gap-1.5">
          {options.align && (
            <SegmentedControl
              hideLabel
              label={t('designer.properties.textAlign')}
              value={configString(config, 'align', 'center')}
              options={[
                { value: 'left', label: t('designer.properties.alignLeft'), icon: <AlignLeft size={13} /> },
                { value: 'center', label: t('designer.properties.alignCenter'), icon: <AlignCenter size={13} /> },
                { value: 'right', label: t('designer.properties.alignRight'), icon: <AlignRight size={13} /> },
              ]}
              onChange={(align) => onConfigChange({ align })}
            />
          )}
          {options.verticalAlign && (
            <SegmentedControl
              hideLabel
              label={t('designer.inspector.fields.verticalAlign')}
              value={configString(config, 'verticalAlign', 'middle')}
              options={[
                { value: 'top', label: t('designer.properties.alignTop'), icon: <ArrowUpToLine size={13} /> },
                {
                  value: 'middle',
                  label: t('designer.properties.alignCenterVertical'),
                  icon: <FoldVertical size={13} />,
                },
                { value: 'bottom', label: t('designer.properties.alignBottom'), icon: <ArrowDownToLine size={13} /> },
              ]}
              onChange={(verticalAlign) => onConfigChange({ verticalAlign })}
            />
          )}
          {options.style && (
            <FigmaIconButton
              title={t('designer.inspector.fields.italic')}
              aria-label={t('designer.inspector.fields.italic')}
              aria-pressed={config.fontStyle === 'italic'}
              active={config.fontStyle === 'italic'}
              onClick={() => onConfigChange({ fontStyle: config.fontStyle === 'italic' ? 'normal' : 'italic' })}
              className="h-7 w-7"
            >
              <Italic size={13} />
            </FigmaIconButton>
          )}
        </div>
      )}
      {options.spacing && (
        <PropPair>
          <FigmaNumberField
            prefix="↕"
            ariaLabel={t('designer.inspector.fields.lineHeight')}
            value={configNumber(config, 'lineHeight', 1.4)}
            min={0.5}
            max={4}
            step={0.1}
            onChange={(lineHeight) => onConfigChange({ lineHeight })}
            className="h-7"
          />
          <FigmaNumberField
            prefix="↔"
            ariaLabel={t('designer.inspector.fields.letterSpacing')}
            value={configNumber(config, 'letterSpacing', 0)}
            min={-10}
            max={40}
            step={0.5}
            unit="px"
            onChange={(letterSpacing) => onConfigChange({ letterSpacing })}
            className="h-7"
          />
        </PropPair>
      )}
    </InspectorSection>
  )
}

export interface AppearanceOptions {
  fill?: boolean
  fillFallback?: string
  opacity?: boolean
  border?: boolean
  radius?: boolean
  radiusFallback?: number
}

/** Fill, opacity, border and corner radius applied by the shared widget frame, plus type colours. */
export function AppearanceSection({
  widget,
  onConfigChange,
  options = {},
  children,
  defaultOpen = true,
}: SectionProps & { options?: AppearanceOptions; children?: ReactNode; defaultOpen?: boolean }) {
  const { t } = useTranslation()
  const config = widget.config
  const showFill = options.fill !== false
  const borderWidth = configNumber(config, 'borderWidth', 0)
  return (
    <InspectorSection
      id="design.appearance"
      title={t('designer.inspector.groups.appearance')}
      defaultOpen={defaultOpen}
    >
      {showFill && (
        <ColorControl
          label={t('designer.inspector.fields.fill')}
          value={configString(config, 'background', options.fillFallback ?? '#ffffff')}
          onChange={(background) => onConfigChange({ background })}
          opacity={options.opacity !== false ? configNumber(config, 'opacity', 1) : undefined}
          onOpacityChange={options.opacity !== false ? (opacity) => onConfigChange({ opacity }) : undefined}
        />
      )}
      {!showFill && options.opacity !== false && (
        <NumberControl
          label={t('designer.properties.opacity')}
          value={Math.round(configNumber(config, 'opacity', 1) * 100)}
          min={0}
          max={100}
          unit="%"
          onChange={(value) => onConfigChange({ opacity: value / 100 })}
        />
      )}
      {children}
      {options.border !== false && (
        <>
          <ColorControl
            label={t('designer.inspector.fields.border')}
            value={configString(config, 'borderColor', '#cbd5e1')}
            onChange={(borderColor) => onConfigChange({ borderColor, ...(borderWidth > 0 ? {} : { borderWidth: 1 }) })}
          />
          <PropRow label="">
            <FigmaNumberField
              prefix="▭"
              ariaLabel={t('designer.properties.borderWidth')}
              value={borderWidth}
              min={0}
              max={20}
              unit="px"
              onChange={(value) => onConfigChange({ borderWidth: value })}
              className="flex-1"
            />
            <CompactSelect
              label={t('designer.inspector.fields.borderStyle')}
              value={configString(config, 'borderStyle', 'solid')}
              options={[
                { value: 'solid', label: t('designer.inspector.borderStyles.solid') },
                { value: 'dashed', label: t('designer.inspector.borderStyles.dashed') },
                { value: 'dotted', label: t('designer.inspector.borderStyles.dotted') },
              ]}
              onChange={(borderStyle) => onConfigChange({ borderStyle })}
              className="w-24"
            />
          </PropRow>
        </>
      )}
      {options.radius !== false && (
        <NumberControl
          label={t('designer.properties.cornerRadius')}
          prefix="◜"
          value={configNumber(config, 'radius', options.radiusFallback ?? 0)}
          min={0}
          unit="px"
          onChange={(radius) => onConfigChange({ radius: Math.max(0, radius) })}
        />
      )}
    </InspectorSection>
  )
}

/** Drop shadow of the widget frame (collapsed by default). */
export function EffectsSection({ widget, onConfigChange }: SectionProps) {
  const { t } = useTranslation()
  return (
    <InspectorSection id="design.effects" title={t('designer.inspector.groups.effects')} defaultOpen={false}>
      <SelectControl
        label={t('designer.properties.shadow')}
        value={configString(widget.config, 'shadowSize', 'none')}
        options={WIDGET_SHADOW_SIZES.map((size) => ({ value: size, label: t(`designer.inspector.shadows.${size}`) }))}
        onChange={(shadowSize) => onConfigChange({ shadowSize })}
      />
    </InspectorSection>
  )
}

/** Rarely used settings (collapsed by default). */
export function AdvancedSection({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <InspectorSection id="design.advanced" title={t('designer.inspector.groups.advanced')} defaultOpen={false}>
      {children}
    </InspectorSection>
  )
}
