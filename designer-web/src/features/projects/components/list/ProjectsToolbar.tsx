import type { ReactNode } from 'react'
import { Archive } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'
import { SearchField } from '@/common/components/SearchField'
import type { SortState } from '@/hooks/useSortState'
import type { ProjectListScope, ProjectViewMode } from '../../hooks/useProjectList'
import type { ProjectSortField } from '../../utils/project-list.utils'
import { ProjectSortSelect, ProjectViewToggle } from './ProjectListControls'

interface ProjectsToolbarProps {
  search: string
  onSearchChange: (value: string) => void
  scope: ProjectListScope
  onScopeChange: (value: ProjectListScope) => void
  activeCount: number
  archivedCount: number
  sort: SortState<ProjectSortField>
  onSortChange: (sort: SortState<ProjectSortField>) => void
  viewMode: ProjectViewMode
  onViewModeChange: (value: ProjectViewMode) => void
}

/** "All projects / Archive" scope tabs on the left; sort, search and view toggle on the right. */
export function ProjectsToolbar({
  search,
  onSearchChange,
  scope,
  onScopeChange,
  activeCount,
  archivedCount,
  sort,
  onSortChange,
  viewMode,
  onViewModeChange,
}: ProjectsToolbarProps) {
  const { t } = useTranslation()

  return (
    <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-1 rounded-lg bg-pj-hover p-1" role="tablist">
        <ScopeTab selected={scope === 'active'} onSelect={() => onScopeChange('active')}>
          <span>{t('projects.status.allProjects')}</span>
          <CountPill value={activeCount} selected={scope === 'active'} />
        </ScopeTab>
        <ScopeTab selected={scope === 'archived'} onSelect={() => onScopeChange('archived')}>
          <Archive size={15} aria-hidden="true" />
          <span>{t('projects.status.archived')}</span>
          {archivedCount > 0 && <CountPill value={archivedCount} selected={scope === 'archived'} />}
        </ScopeTab>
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

function ScopeTab({ selected, onSelect, children }: { selected: boolean; onSelect: () => void; children: ReactNode }) {
  return (
    <Button
      variant="ghost"
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onSelect}
      className={cn(
        'h-auto gap-1.5 rounded-md px-3 py-1.5 text-xs active:scale-100',
        selected
          ? 'bg-pj-surface font-medium text-pj-fg shadow-sm hover:bg-pj-surface hover:text-pj-fg'
          : 'font-normal text-pj-muted hover:bg-pj-surface/50 hover:text-pj-fg',
      )}
    >
      {children}
    </Button>
  )
}

function CountPill({ value, selected }: { value: number; selected: boolean }) {
  return (
    <span
      className={cn(
        'rounded-full px-1.5 py-0.5 text-3xs font-semibold leading-none',
        selected ? 'bg-pj-accent-soft text-pj-accent' : 'bg-pj-surface text-pj-muted',
      )}
    >
      {value}
    </span>
  )
}
