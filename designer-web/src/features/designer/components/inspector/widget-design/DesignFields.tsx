import { PositionSection } from '../FigmaDesignSections'
import type { TypeDesignProps } from './widget-design.types'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { WidgetConfig } from '@/features/widgets/types'
import { configString } from '../../../utils/inspector.utils'
import { InspectorFlatSection, InspectorSection } from '../../InspectorSection'
import { ColorControl, TextControl, ToggleControl } from '../InspectorControls'

/** "Require confirmation" switch and its message, for controls that write tags. */
export function WriteConfirmFields({
  config,
  onConfigChange,
}: {
  config: WidgetConfig
  /** `options.historyGroup` overrides the default undo grouping (one step per edited key set). */
  onConfigChange: (patch: WidgetConfig, options?: { historyGroup?: string }) => void
}) {
  const { t } = useTranslation()
  return (
    <>
      <ToggleControl
        label={t('designer.inspector.fields.requireConfirm')}
        value={config.confirm === true}
        onChange={(confirm) => onConfigChange({ confirm })}
      />
      {config.confirm === true && (
        <TextControl
          enableSymbols
          label={t('designer.inspector.fields.confirmMessage')}
          value={configString(config, 'confirmMessage')}
          commitOnBlur
          onChange={(confirmMessage) => onConfigChange({ confirmMessage: confirmMessage.trim() || undefined })}
        />
      )}
    </>
  )
}

/** A number field that may be empty (no limit); invalid text keeps the previous value. */
export function OptionalNumberControl({
  label,
  value,
  onChange,
}: {
  label: string
  value: unknown
  onChange: (value: number | undefined) => void
}) {
  return (
    <TextControl
      label={label}
      value={typeof value === 'number' && Number.isFinite(value) ? String(value) : ''}
      mono
      commitOnBlur
      onChange={(text) => {
        const trimmed = text.trim()
        const numeric = Number(trimmed)
        if (trimmed === '') onChange(undefined)
        else if (Number.isFinite(numeric)) onChange(numeric)
      }}
    />
  )
}

export function Section({
  id,
  title,
  children,
  defaultOpen,
  flat = false,
  hideTitle = false,
}: {
  id: string
  title: string
  children: ReactNode
  defaultOpen?: boolean
  flat?: boolean
  hideTitle?: boolean
}) {
  if (flat)
    return (
      <InspectorFlatSection id={`design.${id}`} title={title} hideTitle={hideTitle}>
        {children}
      </InspectorFlatSection>
    )
  return (
    <InspectorSection id={`design.${id}`} title={title} defaultOpen={defaultOpen}>
      {children}
    </InspectorSection>
  )
}

/** Color and label of one state (on/off) of a switch. */
export function StateRow({
  title,
  color,
  label,
  onColor,
  onLabel,
}: {
  title: string
  color: string
  label: string
  onColor: (value: string) => void
  onLabel: (value: string) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="space-y-1 rounded-md border border-border/60 p-1.5">
      <p className="text-3xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
      <ColorControl label={t('designer.properties.color')} value={color} onChange={onColor} />
      <TextControl enableSymbols label={t('designer.properties.label')} value={label} onChange={onLabel} />
    </div>
  )
}

/** Preserves alignment, anchors, rotation, flips  without repeating W/H/X/Y. */
export function AdvancedGeometryFields({
  widget,
  widgets,
  onChange,
  onConfigChange,
}: Pick<TypeDesignProps, 'widget' | 'widgets' | 'onChange' | 'onConfigChange'>) {
  return (
    <>
      <PositionSection
        widget={widget}
        widgets={widgets}
        onChange={onChange}
        onConfigChange={onConfigChange}
        advancedOnly
      />
    </>
  )
}
