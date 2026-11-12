import { FolderInput, Plus, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { SearchField } from '@/common/components/SearchField'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import type { ProjectStatusFilter } from '../../utils/project-list.utils'

interface ProjectsToolbarProps {
  search: string
  onSearchChange: (value: string) => void
  status: ProjectStatusFilter
  onStatusChange: (value: ProjectStatusFilter) => void
  refreshing: boolean
  onRefresh: () => void
}

/** Search, status filter and refresh above the projects table (same layout as the Users page). */
export function ProjectsToolbar({
  search,
  onSearchChange,
  status,
  onStatusChange,
  refreshing,
  onRefresh,
}: ProjectsToolbarProps) {
  const { t } = useTranslation()

  return (
    <div className="flex flex-wrap items-end gap-3 shrink-0">
      <SearchField
        value={search}
        onChange={onSearchChange}
        placeholder={t('projects.searchPlaceholder')}
        className="min-w-[220px] max-w-md"
      />

      <div className="w-[140px] shrink-0">
        <Select value={status} onValueChange={(value) => onStatusChange(value as ProjectStatusFilter)}>
          <SelectTrigger label={t('projects.columns.status')} className="h-9 text-sm">
            <SelectValue placeholder={t('projects.status.all')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">{t('projects.status.all')}</SelectItem>
            <SelectItem value="RUNNING">{t('projects.status.running')}</SelectItem>
            <SelectItem value="STOPPED">{t('projects.status.stopped')}</SelectItem>
            <SelectItem value="DRAFT">{t('projects.status.draft')}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <SimpleTooltip content={t('projects.refresh')}>
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={onRefresh}
          disabled={refreshing}
          aria-label={t('projects.refresh')}
          className="h-9 w-9 shrink-0"
        >
          <RefreshCw size={15} className={refreshing ? 'animate-spin' : undefined} />
        </Button>
      </SimpleTooltip>
    </div>
  )
}

interface ProjectsHeaderActionsProps {
  /** Shown only for users allowed to create projects. */
  onCreate?: () => void
  /** Import a project package; shown only for users allowed to create projects. */
  onImport?: () => void
}

/** Page-header buttons, mirroring the Users page "Add User" action. */
export function ProjectsHeaderActions({ onCreate, onImport }: ProjectsHeaderActionsProps) {
  const { t } = useTranslation()
  if (!onCreate && !onImport) return null

  return (
    <div className="flex items-center gap-2">
      {onImport && (
        <Button type="button" variant="outline" size="sm" onClick={onImport}>
          <FolderInput size={16} aria-hidden="true" /> {t('projects.import.button')}
        </Button>
      )}
      {onCreate && (
        <Button type="button" size="sm" onClick={onCreate}>
          <Plus size={16} aria-hidden="true" /> {t('projects.newProjectBtn')}
        </Button>
      )}
    </div>
  )
}
