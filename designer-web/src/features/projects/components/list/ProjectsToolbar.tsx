import { FileUp, LayoutGrid, List, Plus, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { SearchField } from '@/common/components/SearchField'
import { Button } from '@/common/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import type { SortOrder, SortState } from '@/hooks/useSortState'
import type { ProjectViewMode } from '../../hooks/useProjectList'
import type { ProjectSortField, ProjectStatusFilter } from '../../utils/project-list.utils'

const SORT_OPTIONS = [
  { value: 'updatedAt-desc', labelKey: 'projects.sort.updatedDesc' },
  { value: 'updatedAt-asc', labelKey: 'projects.sort.updatedAsc' },
  { value: 'tags-desc', labelKey: 'projects.sort.tagsDesc' },
  { value: 'screens-desc', labelKey: 'projects.sort.screensDesc' },
] as const

interface ProjectsToolbarProps {
  search: string
  onSearchChange: (value: string) => void
  status: ProjectStatusFilter
  onStatusChange: (value: ProjectStatusFilter) => void
  sort: SortState<ProjectSortField>
  onSortChange: (sort: SortState<ProjectSortField>) => void
  viewMode: ProjectViewMode
  onViewModeChange: (mode: ProjectViewMode) => void
  refreshing: boolean
  onRefresh: () => void
  /** Shown only for users allowed to create projects. */
  onCreate?: () => void
  /** Import a project package; shown only for users allowed to create projects. */
  onImport?: () => void
}

export function ProjectsToolbar({
  search,
  onSearchChange,
  status,
  onStatusChange,
  sort,
  onSortChange,
  viewMode,
  onViewModeChange,
  refreshing,
  onRefresh,
  onCreate,
  onImport,
}: ProjectsToolbarProps) {
  const { t } = useTranslation()
  const viewButton = (mode: ProjectViewMode, label: string, Icon: typeof List) => (
    <Button
      type="button"
      variant={viewMode === mode ? 'default' : 'ghost'}
      size="icon-xs"
      onClick={() => onViewModeChange(mode)}
      aria-label={label}
      aria-pressed={viewMode === mode}
      title={label}
      className={
        viewMode === mode
          ? 'bg-primary text-white shadow-xs'
          : 'text-muted-foreground hover:bg-background hover:text-foreground'
      }
    >
      <Icon size={16} />
    </Button>
  )

  return (
    <div className="flex flex-col xl:flex-row items-stretch xl:items-end justify-between gap-3 shrink-0">
      <div className="flex flex-1 items-end gap-2.5 flex-wrap">
        <SearchField value={search} onChange={onSearchChange} placeholder={t('projects.searchPlaceholder')} />

        <div className="w-[140px] shrink-0">
          <Select value={status} onValueChange={(value) => onStatusChange(value as ProjectStatusFilter)}>
            <SelectTrigger label={t('table.status')}>
              <SelectValue placeholder={t('projects.status.all')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t('projects.status.all')}</SelectItem>
              <SelectItem value="RUNNING">{t('projects.status.running')}</SelectItem>
              <SelectItem value="STOPPED">{t('projects.status.stopped')}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="w-[160px] shrink-0">
          <Select
            value={`${sort.field}-${sort.order}`}
            onValueChange={(value) => {
              const [field, order] = value.split('-') as [ProjectSortField, SortOrder]
              onSortChange({ field, order })
            }}
          >
            <SelectTrigger label={t('projects.sort.label')}>
              <SelectValue placeholder={t('projects.sort.label')} />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {t(option.labelKey)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex items-end gap-2 flex-wrap sm:flex-nowrap shrink-0">
        <div className="flex h-9 items-center gap-0.5 rounded-xl border border-input bg-field p-[3px]" role="group">
          {viewButton('table', t('projects.viewTable'), List)}
          {viewButton('grid', t('projects.viewGrid'), LayoutGrid)}
        </div>

        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={onRefresh}
          disabled={refreshing}
          aria-label={t('projects.refresh')}
          title={t('projects.refresh')}
        >
          <RefreshCw size={16} className={refreshing ? 'animate-spin' : undefined} />
        </Button>

        {onImport && (
          <Button type="button" variant="outline" onClick={onImport} className="gap-2">
            <FileUp size={16} aria-hidden="true" />
            <span>{t('projects.import.button')}</span>
          </Button>
        )}
        {onCreate && (
          <Button type="button" onClick={onCreate} className="gap-2 font-semibold shadow-sm">
            <Plus size={18} className="stroke-[2.5]" />
            <span>{t('projects.newProjectBtn')}</span>
          </Button>
        )}
      </div>
    </div>
  )
}
