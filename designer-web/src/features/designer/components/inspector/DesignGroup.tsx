import { Children, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { InspectorDot, InspectorFlatSection, InspectorSection } from '../InspectorSection'
import type { DesignGroupKind } from '../../utils/inspector.utils'

/**
 * Remembered open/closed state key of each main group. Content keeps
 * `design.content`, which the text template field opens when it is focused
 * from the canvas.
 */
const GROUP_IDS: Record<DesignGroupKind, string> = {
  content: 'design.content',
  layout: 'design.layoutGroup',
  style: 'design.styleGroup',
  frame: 'design.frameGroup',
  effects: 'design.effectsGroup',
  basic: 'design.basicGroup',
  advanced: 'design.advancedGroup',
}

const GROUP_TITLE_KEYS = {
  content: 'designer.inspector.groups.content',
  layout: 'designer.inspector.groups.layout',
  style: 'designer.inspector.groups.style',
  frame: 'designer.inspector.groups.frame',
  effects: 'designer.inspector.groups.effectsAdvanced',
  basic: 'designer.inspector.groups.basicConfig',
  advanced: 'designer.inspector.groups.advancedConfig',
} as const satisfies Record<DesignGroupKind, string>

/** Rarely used groups: collapsible, closed by default. */
const COLLAPSIBLE_KINDS = new Set<DesignGroupKind>(['frame', 'effects', 'advanced'])

/**
 * One of the main groups of the Design tab, always in the order
 * Content → Layout → Style → Effects & advanced. The shared sections passed as
 * children (Position, Fill, Stroke…) render as titled blocks of the group.
 * Simple widgets (TEXT) use just Basic and Advanced configuration instead.
 * Content, Layout, Style and Basic are always-open flat sections (`InspectorFlatSection`);
 * Frame, Effects & advanced and Advanced configuration are collapsible, start
 * closed and show a dot when something in them is configured. A group without
 * children is not rendered.
 */
export function DesignGroup({
  kind,
  configured = false,
  children,
}: {
  kind: DesignGroupKind
  /** Whether the group holds non-default settings (shown as a dot next to the title). */
  configured?: boolean
  children?: ReactNode
}) {
  const { t } = useTranslation()
  if (Children.toArray(children).length === 0) return null
  if (!COLLAPSIBLE_KINDS.has(kind)) {
    return (
      <InspectorFlatSection id={GROUP_IDS[kind]} title={t(GROUP_TITLE_KEYS[kind])}>
        {children}
      </InspectorFlatSection>
    )
  }
  return (
    <InspectorSection
      id={GROUP_IDS[kind]}
      title={t(GROUP_TITLE_KEYS[kind])}
      emphasis={kind === 'basic' || kind === 'advanced'}
      defaultOpen={false}
      meta={configured ? <InspectorDot label={t('designer.inspector.configured')} /> : undefined}
    >
      {children}
    </InspectorSection>
  )
}
