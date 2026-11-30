import { Archive } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { SearchField } from '@/common/components/SearchField'
import type { SortState } from '@/hooks/useSortState'
import type { ProjectViewMode } from '../../hooks/useProjectList'
import type { ProjectSortField } from '../../utils/project-list.utils'
import { ProjectSortSelect, ProjectViewToggle } from './ProjectListControls'

interface ProjectsToolbarProps {
  search: string
  onSearchChange: (value: string) => void
  totalCount: number
  sort: SortState<ProjectSortField>
  onSortChange: (sort: SortState<ProjectSortField>) => void
  viewMode: ProjectViewMode
  onViewModeChange: (value: ProjectViewMode) => void
}

/** "All projects / Archive" tabs on the left; sort, search and view toggle on the right. */
export function ProjectsToolbar({
  search,
  onSearchChange,
  totalCount,
  sort,
  onSortChange,
  viewMode,
  onViewModeChange,
}: ProjectsToolbarProps) {
  const { t } = useTranslation()

  return (
    <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-1 rounded-lg bg-pj-hover p-1" role="tablist">
        <Button
          variant="ghost"
          type="button"
          role="tab"
          aria-selected="true"
          className="h-auto gap-1.5 rounded-md bg-pj-surface px-3 py-1.5 text-xs font-medium text-pj-fg shadow-sm hover:bg-pj-surface hover:text-pj-fg active:scale-100"
        >
          <span>{t('projects.status.allProjects')}</span>
          <span className="rounded-full bg-pj-accent-soft px-1.5 py-0.5 text-3xs font-semibold leading-none text-pj-accent">
            {totalCount}
          </span>
        </Button>
        {/* Archive is not implemented yet: the tab is shown but does nothing. */}
        <Button
          variant="ghost"
          type="button"
          role="tab"
          aria-selected="false"
          className="h-auto gap-1.5 rounded-md px-3 py-1.5 text-xs font-normal text-pj-muted hover:bg-pj-surface/50 hover:text-pj-fg active:scale-100"
        >
          <Archive size={15} aria-hidden="true" />
          <span>{t('projects.status.archived')}</span>
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <ProjectSortSelect sort={sort} onSortChange={onSortChange} />
        <SearchField
          value={search}
          onChange={onSearchChange}
          placeholder={t('projects.searchPlaceholder')}
          hideLabel
          className="w-[280px] max-w-full flex-none"
          inputClassName="h-[34px] rounded-lg border-pj-border bg-pj-surface text-xs text-pj-fg shadow-pj-xs placeholder:text-pj-placeholder focus-visible:border-pj-accent focus-visible:ring-2 focus-visible:ring-pj-accent-soft"
        />
        <ProjectViewToggle value={viewMode} onChange={onViewModeChange} />
      </div>
    </div>
  )
}
