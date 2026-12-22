import type { CSSProperties, DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Folder, FolderOpen } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { SidebarCaret } from '@/common/components/ui/sidebar-panel'

interface TagFolderRowProps {
  name: string
  count: number
  open: boolean
  style: CSSProperties
  onToggle: () => void
  /** Drags every tag of the folder onto the canvas. */
  onDragStart?: (event: DragEvent<HTMLElement>) => void
}

/** A folder of the variable explorer (tags sharing a name prefix): caret, tinted folder icon, name and count. */
export function TagFolderRow({ name, count, open, style, onToggle, onDragStart }: TagFolderRowProps) {
  const { t } = useTranslation()
  const Icon = open ? FolderOpen : Folder
  return (
    <div style={style}>
      <Button
        type="button"
        variant="ghost"
        onClick={onToggle}
        draggable={Boolean(onDragStart)}
        onDragStart={onDragStart}
        aria-expanded={open}
        aria-label={t('designer.dataTab.folder', { name, count })}
        data-tag-folder={name}
        className="flex h-full w-full items-center justify-start gap-2 rounded-md pr-2 pl-2 text-left font-normal hover:bg-accent/70 focus-visible:bg-accent/70 focus-visible:ring-0 focus-visible:ring-offset-0"
      >
        <SidebarCaret open={open} />
        <Icon className="size-3.5 shrink-0 fill-primary/15 text-primary/70" aria-hidden="true" />
        <span className="min-w-0 truncate text-sm font-medium text-foreground">{name}</span>
        <span className="ml-auto shrink-0 text-2xs text-muted-foreground tabular-nums">({count})</span>
      </Button>
    </div>
  )
}
