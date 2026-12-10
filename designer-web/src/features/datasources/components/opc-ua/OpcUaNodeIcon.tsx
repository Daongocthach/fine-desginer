import { useTranslation } from 'react-i18next'
import {
  Boxes,
  Braces,
  Check,
  CircleDot,
  Folder,
  FolderOpen,
  Hash,
  Tag,
  Terminal,
  ToggleRight,
  Type,
} from 'lucide-react'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import type { OpcUaBrowseNode } from '../../types'
import { isVariableNode } from '../../utils/opc-ua.utils'

/** Horizontal indent per tree level, in px. */
export const OPC_UA_LEVEL_INDENT = 20

/** x position (px) of the vertical guide line drawn under a parent at `depth - 1`. */
export const opcUaGuideX = (depth: number) => (depth - 1) * OPC_UA_LEVEL_INDENT + 14

/** Short uppercase data-type label for compact tree/search rows. */
export function formatShortDataType(dataType?: string | null): string | null {
  const raw = dataType?.trim()
  if (!raw) return null
  const upper = raw.toUpperCase()
  if (upper === 'BOOLEAN') return 'BOOL'
  if (upper === 'STRING') return 'STR'
  return upper.length > 10 ? `${upper.slice(0, 9)}…` : upper
}

function variableIcon(dataType?: string | null) {
  const lower = (dataType ?? '').toLowerCase()
  if (lower.includes('bool')) return ToggleRight
  if (lower.includes('string') || lower.includes('char') || lower.includes('xml')) return Type
  if (lower.includes('json') || lower.includes('struct') || lower.includes('extension')) return Braces
  if (
    lower.includes('int') ||
    lower.includes('float') ||
    lower.includes('double') ||
    lower.includes('byte') ||
    lower.includes('number') ||
    lower.includes('decimal') ||
    lower.includes('duration')
  ) {
    return Hash
  }
  return Tag
}

/**
 * Vertical guides for continuing ancestors plus this row's own branch (├ or └).
 * Depth 0 (Objects root) has no guides.
 */
export function OpcUaTreeGuides({
  depth,
  guides,
  isLast,
}: {
  depth: number
  guides: readonly boolean[]
  isLast: boolean
}) {
  if (depth <= 0) return null
  const line = 'pointer-events-none absolute w-px bg-border/80'
  return (
    <>
      {guides.map((continues, index) =>
        continues ? (
          <span
            key={index}
            aria-hidden="true"
            className={cn(line, 'inset-y-0')}
            style={{ left: opcUaGuideX(index + 1) }}
          />
        ) : null,
      )}
      <span
        aria-hidden="true"
        className={cn(line, 'top-0', isLast ? 'h-[17px]' : 'bottom-0')}
        style={{ left: opcUaGuideX(depth) }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-[17px] h-px w-1.5 bg-border/80"
        style={{ left: opcUaGuideX(depth) }}
      />
    </>
  )
}

/** Icon representing an OPC UA node by its role (root, folder, variable data type, method). */
export function OpcUaNodeIcon({
  node,
  kind,
  expanded = false,
  selected = false,
}: {
  node?: OpcUaBrowseNode
  kind: 'objects' | 'folder' | 'leaf'
  expanded?: boolean
  selected?: boolean
}) {
  const baseClass = cn('size-3.5 shrink-0 transition-colors', selected ? 'text-primary' : 'text-muted-foreground')

  if (kind === 'objects') {
    return <Boxes className={baseClass} strokeWidth={1.8} aria-hidden="true" />
  }

  if (kind === 'folder') {
    const FolderIcon = expanded ? FolderOpen : Folder
    return <FolderIcon className={baseClass} strokeWidth={1.8} aria-hidden="true" />
  }

  if (node && isVariableNode(node)) {
    const Icon = variableIcon(node.dataType)
    return <Icon className={baseClass} strokeWidth={1.8} aria-hidden="true" />
  }

  if (node && node.nodeClass.toUpperCase() === 'METHOD') {
    return <Terminal className={baseClass} strokeWidth={1.8} aria-hidden="true" />
  }

  return <CircleDot className={cn(baseClass, !selected && 'text-muted-foreground/70')} strokeWidth={1.8} aria-hidden="true" />
}

/** Compact indicator that an OPC UA variable is already linked to a project tag. */
export function OpcUaLinkedBadge() {
  const { t } = useTranslation()
  return (
    <SimpleTooltip content={t('ioBrowser.linkedTagSuccess')}>
      <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-success/12 text-success">
        <Check className="size-3" strokeWidth={2.5} aria-label={t('ioBrowser.linkedTag')} />
      </span>
    </SimpleTooltip>
  )
}
