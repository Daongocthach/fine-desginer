import { FolderInput, Plus, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { SearchField } from '@/common/components/SearchField'
import { Button } from '@/common/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import type { SortState } from '@/hooks/useSortState'
import type { ProjectSortField, ProjectStatusFilter } from '../../utils/project-list.utils'

interface ProjectsToolbarProps {
  search: string
  onSearchChange: (value: string) => void
  status: ProjectStatusFilter
  onStatusChange: (value: ProjectStatusFilter) => void
  sort?: SortState<ProjectSortField>
  onSortChange?: (sort: SortState<ProjectSortField>) => void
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
  refreshing,
  onRefresh,
  onCreate,
  onImport,
}: ProjectsToolbarProps) {
  const { t } = useTranslation()

  return (
    <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-3.5 shrink-0">
      <div className="flex flex-1 items-end gap-3 flex-wrap sm:flex-nowrap min-w-0">
        <div className="flex-1 min-w-[220px] max-w-sm">
          <SearchField
            value={search}
            onChange={onSearchChange}
            placeholder={t('projects.searchPlaceholder')}
            className="w-full max-w-none"
            inputClassName="h-9 rounded-[8px] text-sm bg-white dark:bg-[#0f172a] border-slate-200 dark:border-slate-800"
          />
        </div>

        <div className="w-[140px] shrink-0">
          <Select value={status} onValueChange={(value) => onStatusChange(value as ProjectStatusFilter)}>
            <SelectTrigger
              label={t('projects.columns.status')}
              className="h-9 rounded-[8px] text-sm font-medium bg-white dark:bg-[#0f172a] border-slate-200 dark:border-slate-800 shadow-2xs"
            >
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
      </div>

      <div className="flex items-center gap-2.5 shrink-0 self-end">
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={onRefresh}
          disabled={refreshing}
          aria-label={t('projects.refresh')}
          title={t('projects.refresh')}
          className="h-9 w-9 p-0 rounded-[8px] shrink-0 bg-white dark:bg-[#0f172a] border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 shadow-2xs"
        >
          <RefreshCw size={15} className={refreshing ? 'animate-spin' : undefined} />
        </Button>

        {onImport && (
          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={onImport}
            className="h-9 px-3.5 rounded-[8px] whitespace-nowrap shrink-0 gap-1.5 text-xs sm:text-sm font-medium bg-white dark:bg-[#0f172a] border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 shadow-2xs"
          >
            <FolderInput size={15} aria-hidden="true" />
            <span>{t('projects.import.button')}</span>
          </Button>
        )}

        {onCreate && (
          <Button
            type="button"
            size="md"
            onClick={onCreate}
            className="h-9 px-4 rounded-[8px] whitespace-nowrap shrink-0 gap-1.5 font-medium shadow-xs bg-blue-600 hover:bg-blue-700 text-white"
          >
            <Plus size={16} aria-hidden="true" />
            <span>{t('projects.newProjectBtn')}</span>
          </Button>
        )}
      </div>
    </div>
  )
}
