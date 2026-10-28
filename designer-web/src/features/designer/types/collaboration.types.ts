import type { DesignerWidget } from '@/features/widgets/types'

/** Someone with the same screen open in the designer (one per browser tab). */
export interface CollaborationPeer {
  peerId: string
  userId: string
  username: string
  displayName: string | null
  role?: string
  /** Locale whose texts the peer edits; document changes only apply between equal locales. */
  locale: string | null
  canEdit: boolean
}

/** A peer plus what it currently points at on the screen. */
export interface CollaborationPeerState extends CollaborationPeer {
  /** Pointer position in screen pixels; null while outside the canvas. */
  cursor: { x: number; y: number } | null
  selectedIds: string[]
}

/**
 * Changed fields of one widget. `fields` replaces top-level fields, `config`
 * replaces single config keys and `configRemoved` deletes config keys;
 * `unset` lists top-level fields that became undefined.
 */
export interface WidgetFieldPatch {
  id: string
  fields?: Record<string, unknown>
  unset?: string[]
  config?: Record<string, unknown>
  configRemoved?: string[]
}

/** Document changes sent to (or received from) the other editors of the screen. */
export interface DesignChanges {
  add?: DesignerWidget[]
  patches?: WidgetFieldPatch[]
  remove?: string[]
  /** Changed screen fields. */
  screen?: Record<string, unknown>
}

/** Part of the project another user changed (server: ProjectChangeScope). */
export type ProjectChangeScope =
  | 'project'
  | 'screens'
  | 'design'
  | 'tags'
  | 'datasources'
  | 'symbols'
  | 'code'
  | 'localization'
  | 'members'
  | 'runtime'
  | 'database-connections'
  | 'library'
  | 'widgets'
  /** The current user's pending MCP draft of a screen. */
  | 'agent-drafts'

export type CollaborationStatus = 'idle' | 'connecting' | 'open' | 'unavailable'
