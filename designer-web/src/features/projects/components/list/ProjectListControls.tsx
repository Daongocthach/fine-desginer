import { LayoutGrid, List } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/common/components/ui/toggle-group'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { SortState } from '@/hooks/useSortState'
import type { ProjectViewMode } from '../../hooks/useProjectList'
import type { ProjectSortField } from '../../utils/project-list.utils'

/** Presets of the "Sort by" dropdown; a header-click sort outside these shows no preset. */
const SORT_PRESETS: readonly { key: string; labelKey: string; sort: SortState<ProjectSortField> }[] = [
  { key: 'newest', labelKey: 'projects.sort.newest', sort: { field: 'updatedAt', order: 'desc' } },
  { key: 'oldest', labelKey: 'projects.sort.oldest', sort: { field: 'updatedAt', order: 'asc' } },
  { key: 'name', labelKey: 'projects.sort.nameAsc', sort: { field: 'name', order: 'asc' } },
  { key: 'screens', labelKey: 'projects.sort.screensDesc', sort: { field: 'screens', order: 'desc' } },
]

interface ProjectSortSelectProps {
  sort: SortState<ProjectSortField>
  onSortChange: (sort: SortState<ProjectSortField>) => void
}

export function ProjectSortSelect({ sort, onSortChange }: ProjectSortSelectProps) {
  const { t } = useTranslation()
  const current = SORT_PRESETS.find((preset) => preset.sort.field === sort.field && preset.sort.order === sort.order)

  return (
    <div className="flex items-center gap-2">
      <span className="hidden whitespace-nowrap text-xs text-pj-muted md:inline">{t('projects.sort.by')}</span>
      <Select
        value={current?.key ?? ''}
        onValueChange={(key) => {
          const preset = SORT_PRESETS.find((item) => item.key === key)
          if (preset) onSortChange(preset.sort)
        }}
      >
        <SelectTrigger
          aria-label={t('projects.sort.by')}
          className="h-[30px] w-auto min-w-0 gap-1.5 rounded-lg border-pj-border bg-pj-surface px-2.5 text-xs text-pj-fg shadow-pj-xs hover:bg-pj-hover [&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:text-pj-muted"
        >
          <SelectValue placeholder={t('projects.sort.custom')} />
        </SelectTrigger>
        <SelectContent align="end" className="text-xs">
          {SORT_PRESETS.map((preset) => (
            <SelectItem key={preset.key} value={preset.key}>
              {t(preset.labelKey)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

interface ProjectViewToggleProps {
  value: ProjectViewMode
  onChange: (value: ProjectViewMode) => void
}

const VIEW_OPTIONS = [
  { value: 'table', labelKey: 'projects.view.table', Icon: List },
  { value: 'grid', labelKey: 'projects.view.grid', Icon: LayoutGrid },
] as const

export function ProjectViewToggle({ value, onChange }: ProjectViewToggleProps) {
  const { t } = useTranslation()
  return (
    <ToggleGroup
      type="single"
      value={value}
      onValueChange={(next) => next && onChange(next as ProjectViewMode)}
      aria-label={t('projects.view.label')}
      className="gap-0 rounded-lg border border-pj-border bg-pj-surface p-0.5 shadow-pj-xs"
    >
      {VIEW_OPTIONS.map(({ value: option, labelKey, Icon }) => (
        <SimpleTooltip key={option} content={t(labelKey)}>
          <ToggleGroupItem
            value={option}
            aria-label={t(labelKey)}
            className="h-6 w-6 min-w-0 rounded-md p-1 text-pj-muted hover:bg-pj-hover hover:text-pj-fg data-[state=on]:bg-pj-accent-soft data-[state=on]:text-pj-accent"
          >
            <Icon size={16} />
          </ToggleGroupItem>
        </SimpleTooltip>
      ))}
    </ToggleGroup>
  )
}
