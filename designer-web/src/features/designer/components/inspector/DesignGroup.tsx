import { Children, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { InspectorDot, InspectorSection } from '../InspectorSection'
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
  effects: 'design.effectsGroup',
}

const GROUP_TITLE_KEYS = {
  content: 'designer.inspector.groups.content',
  layout: 'designer.inspector.groups.layout',
  style: 'designer.inspector.groups.style',
  effects: 'designer.inspector.groups.effectsAdvanced',
} as const satisfies Record<DesignGroupKind, string>

/**
 * One of the main groups of the Design tab, always in the order
 * Content → Layout → Style → Effects & advanced. The shared sections passed as
 * children (Position, Fill, Stroke…) render as titled blocks of the group.
 * Effects & advanced starts collapsed and shows a dot when something in it is
 * configured. A group without children is not rendered.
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
  return (
    <InspectorSection
      id={GROUP_IDS[kind]}
      title={t(GROUP_TITLE_KEYS[kind])}
      defaultOpen={kind !== 'effects'}
      meta={configured ? <InspectorDot label={t('designer.inspector.configured')} /> : undefined}
    >
      {children}
    </InspectorSection>
  )
}
