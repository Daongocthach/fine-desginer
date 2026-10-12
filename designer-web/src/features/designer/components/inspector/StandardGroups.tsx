import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import { hasShadowEffect } from '../../utils/inspector.utils'
import { InspectorSection } from '../InspectorSection'
import { DesignGroup } from './DesignGroup'
import {
  AppearanceSection,
  AutoLayoutSection,
  DimensionsSection,
  EffectsSection,
  FillSection,
  PositionSection,
  StrokeSection,
} from './FigmaDesignSections'

interface GroupProps {
  widget: DesignerWidget
  onConfigChange: (patch: WidgetConfig) => void
}

/**
 * Position and size blocks shared by every widget, plus the layout rows of the
 * widget type. Rendered inside a `DesignGroup kind="layout"`.
 */
export function LayoutBlocks({
  widget,
  widgets,
  onChange,
  onConfigChange,
  autoLayout = false,
  extra,
}: GroupProps & {
  widgets: DesignerWidget[]
  onChange: (patch: WidgetPatch) => void
  /** Containers get the auto-layout block instead of the plain size block. */
  autoLayout?: boolean
  /** Extra layout rows of the widget type (e.g. direction of a radio group). */
  extra?: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <>
      <PositionSection widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} />
      {autoLayout ? (
        <AutoLayoutSection widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} />
      ) : (
        <DimensionsSection widget={widget} onChange={onChange} onConfigChange={onConfigChange} />
      )}
      {extra && (
        <InspectorSection id="design.layout.extra" title={t('designer.inspector.groups.layout')}>
          {extra}
        </InspectorSection>
      )}
    </>
  )
}

/** Layout group: Position, Size (or auto layout) and the layout rows of the widget type. */
export function StandardLayoutGroup(props: Parameters<typeof LayoutBlocks>[0]) {
  return (
    <DesignGroup kind="layout">
      <LayoutBlocks {...props} />
    </DesignGroup>
  )
}

export interface StandardStyleGroupProps extends GroupProps {
  onChange?: (patch: WidgetPatch) => void
  /** One-click styles of the widget type (`<StylePresets />`), shown first. */
  presets?: ReactNode
  /** A `<TypographySection />` for widgets that draw text. */
  typography?: ReactNode
  /** Colours and sizes specific to the widget type (state colours, track…). */
  typeStyle?: ReactNode
  /** `false` hides the fill block. `unsetColor` is the fill the widget draws while none is set. */
  fill?: false | { unsetColor?: string }
  stroke?: false
  /** `false` hides the corner radius. `fallback` is the radius the widget draws while unset. */
  radius?: false | { fallback: number }
  opacity?: false
}

/**
 * Style group: typography, type specific colours, then opacity/radius, fill
 * and stroke of the widget frame.
 */
export function StandardStyleGroup({
  widget,
  onChange,
  onConfigChange,
  presets,
  typography,
  typeStyle,
  fill,
  stroke,
  radius,
  opacity,
}: StandardStyleGroupProps) {
  const { t } = useTranslation()
  return (
    <DesignGroup kind="style">
      {presets}
      {typography}
      {typeStyle && (
        <InspectorSection id="design.widgetColors" title={t('designer.properties.widgetColors')}>
          {typeStyle}
        </InspectorSection>
      )}
      <AppearanceSection
        widget={widget}
        onChange={onChange}
        onConfigChange={onConfigChange}
        radius={radius}
        opacity={opacity}
      />
      {fill !== false && <FillSection widget={widget} onConfigChange={onConfigChange} unsetColor={fill?.unsetColor} />}
      {stroke !== false && <StrokeSection widget={widget} onConfigChange={onConfigChange} />}
    </DesignGroup>
  )
}

/** Effects and advanced group: shadow, then the rarely used settings of the widget type. */
export function StandardEffectsGroup({
  widget,
  onConfigChange,
  configured = false,
  advanced,
}: GroupProps & {
  /** Whether the widget type has non-default settings of its own in this group. */
  configured?: boolean
  advanced?: ReactNode
}) {
  return (
    <DesignGroup kind="effects" configured={hasShadowEffect(widget.config) || configured}>
      <EffectsSection widget={widget} onConfigChange={onConfigChange} />
      {advanced}
    </DesignGroup>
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
