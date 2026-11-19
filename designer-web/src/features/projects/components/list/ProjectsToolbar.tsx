import { FolderInput, Plus, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { SearchField } from '@/common/components/SearchField'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { ToggleGroup, ToggleGroupItem } from '@/common/components/ui/toggle-group'
import type { ProjectStatusFilter } from '../../utils/project-list.utils'

const STATUS_FILTERS: readonly { value: ProjectStatusFilter; labelKey: string }[] = [
  { value: 'ALL', labelKey: 'projects.status.all' },
  { value: 'RUNNING', labelKey: 'projects.status.running' },
  { value: 'STOPPED', labelKey: 'projects.status.stopped' },
  { value: 'DRAFT', labelKey: 'projects.status.draft' },
]

interface ProjectsToolbarProps {
  search: string
  onSearchChange: (value: string) => void
  status: ProjectStatusFilter
  onStatusChange: (value: ProjectStatusFilter) => void
  refreshing: boolean
  onRefresh: () => void
}

/** Status tabs on the left; search and refresh on the right, above the projects table. */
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
    <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
      <ToggleGroup
        type="single"
        value={status}
        onValueChange={(value) => value && onStatusChange(value as ProjectStatusFilter)}
        aria-label={t('projects.columns.status')}
        className="gap-0.5 rounded-lg border border-border bg-muted p-0.5"
      >
        {STATUS_FILTERS.map(({ value, labelKey }) => (
          <ToggleGroupItem
            key={value}
            value={value}
            className="h-8 rounded-md px-3 text-sm font-medium text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-sm"
          >
            {t(labelKey)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <div className="flex flex-1 items-center justify-end gap-2">
        <SearchField
          value={search}
          onChange={onSearchChange}
          placeholder={t('projects.searchPlaceholder')}
          hideLabel
          className="min-w-[220px] max-w-xs"
          inputClassName="bg-card"
        />
        <SimpleTooltip content={t('projects.refresh')}>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label={t('projects.refresh')}
            className="h-9 w-9 shrink-0 bg-card"
          >
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : undefined} />
          </Button>
        </SimpleTooltip>
      </div>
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
