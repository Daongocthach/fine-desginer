import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { InspectorSection } from '../../InspectorSection'
import { AppearanceFields, FillField, ShadowField, StrokeFields } from '../FigmaDesignSections'
import type { StandardStyleGroupProps } from '../StandardGroups'

export interface AdvancedStyleSectionProps extends Pick<
  StandardStyleGroupProps,
  'widget' | 'onChange' | 'onConfigChange' | 'fill' | 'radius' | 'opacity' | 'stroke'
> {
  children?: ReactNode
}

/** Rarely used style fields, closed by default, followed by widget-specific fields. */
export function AdvancedStyleSection({
  widget,
  onChange,
  onConfigChange,
  fill,
  radius,
  opacity,
  stroke,
  children,
}: AdvancedStyleSectionProps) {
  const { t } = useTranslation()
  return (
    <InspectorSection id="design.advancedGroup" title={t('designer.inspector.groups.advanced')} defaultOpen={false}>
      <ShadowField widget={widget} onConfigChange={onConfigChange} />
      <AppearanceFields
        widget={widget}
        onChange={onChange}
        onConfigChange={onConfigChange}
        radius={radius}
        opacity={opacity}
      />
      {fill !== false && <FillField widget={widget} onConfigChange={onConfigChange} unsetColor={fill?.unsetColor} />}
      {stroke !== false && <StrokeFields widget={widget} onConfigChange={onConfigChange} />}
      {children}
    </InspectorSection>
  )
}
