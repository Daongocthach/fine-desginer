import { Download, Hammer, MoreHorizontal, RotateCcw, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { StatusBadge } from '@/common/components/ui/status-badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { cn } from '@/utils/cn'
import type { ProjectRelease } from '../../types'
import { isServableRelease } from '../../utils/release.utils'
import { ReleaseStatusBadge } from './ReleaseStatusBadge'

const ITEM_CLASS = 'flex cursor-pointer items-center gap-2.5'

/**
 * One badge per release at most: the live one says "running", a plain ready build is just
 * muted text, and only states that need attention (queued / building / failed / legacy) get a badge.
 */
export function ReleaseStatusCell({ release }: { release: ProjectRelease }) {
  const { t } = useTranslation()
  if (release.active) return <StatusBadge tone="ok" label={t('projects.releases.active')} />
  if (release.status === 'READY') {
    return <span className="text-xs text-muted-foreground">{t('projects.releases.statuses.READY')}</span>
  }
  return (
    <div>
      <ReleaseStatusBadge status={release.status} />
      {release.status === 'FAILED' && release.buildError && (
        <p className="mt-1 break-words text-2xs text-destructive">{release.buildError}</p>
      )}
      {release.status === 'LEGACY' && (
        <p className="mt-1 text-2xs text-muted-foreground">{t('projects.releases.legacyHint')}</p>
      )}
    </div>
  )
}

interface ReleaseActionsMenuProps {
  release: ProjectRelease
  disabled?: boolean
  canDelete: boolean
  onActivate: () => void
  onRebuild: () => void
  onExport: () => void
  onDelete: () => void
}

/** Row "…" menu of a release, styled like the project row menu. */
export function ReleaseActionsMenu({
  release,
  disabled,
  canDelete,
  onActivate,
  onRebuild,
  onExport,
  onDelete,
}: ReleaseActionsMenuProps) {
  const { t } = useTranslation()
  const canActivate = !release.active && isServableRelease(release)
  const canRebuild = release.status === 'LEGACY' || release.status === 'FAILED'
  if (!canActivate && !canRebuild && !release.exportable && !canDelete) return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={disabled}
          className="h-7 w-7 rounded-md text-muted-foreground hover:text-foreground"
          aria-label={t('projects.releases.actions')}
        >
          <MoreHorizontal size={16} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        {canActivate && (
          <DropdownMenuItem onClick={onActivate} className={ITEM_CLASS}>
            <RotateCcw size={14} />
            <span>{t('projects.releases.activate')}</span>
          </DropdownMenuItem>
        )}
        {canRebuild && (
          <DropdownMenuItem onClick={onRebuild} className={ITEM_CLASS}>
            <Hammer size={14} />
            <span>{t('projects.releases.rebuild')}</span>
          </DropdownMenuItem>
        )}
        {release.exportable && (
          <DropdownMenuItem onClick={onExport} className={ITEM_CLASS}>
            <Download size={14} />
            <span>{t('projects.releases.export')}</span>
          </DropdownMenuItem>
        )}
        {canDelete && (
          <>
            {(canActivate || canRebuild || release.exportable) && <DropdownMenuSeparator />}
            <DropdownMenuItem
              onClick={onDelete}
              className={cn(ITEM_CLASS, 'text-destructive focus:bg-destructive/10 focus:text-destructive')}
            >
              <Trash2 size={14} />
              <span>{t('projects.releases.delete')}</span>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
