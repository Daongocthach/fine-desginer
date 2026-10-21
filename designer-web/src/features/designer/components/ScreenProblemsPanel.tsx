import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'
import { useScreenProblems } from '../hooks/useScreenProblems'
import { useDesignerActions } from '../stores/designer.store'
import { bindingPropertyLabel } from '../utils/binding.utils'
import type { ScreenProblem, ScreenProblemSeverity } from '../utils/screen-problems.utils'
import { widgetDisplayName } from '../utils/widget-display.utils'

const SEVERITY_ICON: Readonly<Record<ScreenProblemSeverity, LucideIcon>> = {
  error: CircleAlert,
  warning: TriangleAlert,
  info: Info,
}

const SEVERITY_CLASS_NAME: Readonly<Record<ScreenProblemSeverity, string>> = {
  error: 'text-destructive',
  warning: 'text-amber-600 dark:text-amber-400',
  info: 'text-sky-600 dark:text-sky-400',
}

interface ScreenProblemsPanelProps {
  /** Selects the widget of a problem and shows it (pans the canvas, opens the Data tab). */
  onOpenWidget: (widgetId: string) => void
}

/**
 * Problems tab: binding problems of the open screen (missing tags, writes to
 * read-only tags, type mismatches, displays and controls with no tag),
 * updated as the screen is edited. A row selects and shows its widget.
 */
export function ScreenProblemsPanel({ onOpenWidget }: ScreenProblemsPanelProps) {
  const { t } = useTranslation()
  const { problems, widgets, tags } = useScreenProblems()
  const actions = useDesignerActions()
  const widgetById = useMemo(() => new Map(widgets.map((widget) => [widget.id, widget])), [widgets])
  const tagName = useMemo(() => new Map((tags ?? []).map((tag) => [tag.id.toLowerCase(), tag.name])), [tags])
  const counts = { error: 0, warning: 0, info: 0 }
  for (const problem of problems) counts[problem.severity]++

  const message = (problem: ScreenProblem) => {
    const detail = problem.detail ?? ''
    return t(`designer.problems.kinds.${problem.kind}`, {
      property: problem.kind === 'brokenTag' ? detail : bindingPropertyLabel(t, detail),
      tag: problem.tagId ? (tagName.get(problem.tagId.toLowerCase()) ?? problem.tagId) : '',
    })
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-border px-3 py-2 text-[11px]">
        {(['error', 'warning', 'info'] as const).map((severity) => {
          const Icon = SEVERITY_ICON[severity]
          return (
            <span key={severity} className="flex items-center gap-1 text-muted-foreground">
              <Icon size={13} className={SEVERITY_CLASS_NAME[severity]} aria-hidden="true" />
              {t(`designer.problems.severity.${severity}`, { count: counts[severity] })}
            </span>
          )
        })}
      </div>
      {!tags && (
        <p className="shrink-0 px-3 pt-2 text-[11px] text-muted-foreground">{t('designer.problems.tagsLoading')}</p>
      )}
      {problems.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center text-xs text-muted-foreground">
          <CircleCheck size={22} className="text-emerald-500" aria-hidden="true" />
          {t('designer.problems.none')}
        </div>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto py-1" aria-label={t('designer.problems.listLabel')}>
          {problems.map((problem, index) => {
            const Icon = SEVERITY_ICON[problem.severity]
            const widget = widgetById.get(problem.widgetId)
            return (
              <li key={`${problem.widgetId}:${problem.kind}:${problem.detail ?? ''}:${index}`}>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-auto w-full items-start justify-start gap-2 rounded-none px-3 py-1.5 text-left text-xs font-normal whitespace-normal"
                  onClick={() => {
                    actions.select([problem.widgetId])
                    onOpenWidget(problem.widgetId)
                  }}
                >
                  <Icon
                    size={14}
                    className={cn('mt-0.5 shrink-0', SEVERITY_CLASS_NAME[problem.severity])}
                    aria-label={t(`designer.problems.severityLabel.${problem.severity}`)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-foreground">
                      {widget ? widgetDisplayName(t, widget) : problem.widgetId}
                    </span>
                    <span className="block text-muted-foreground">{message(problem)}</span>
                  </span>
                </Button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/** Errors and warnings of the open screen, next to the Problems tab label (nothing when there are none). */
export function ScreenProblemsBadge() {
  const { t } = useTranslation()
  const { problems } = useScreenProblems()
  const errors = problems.filter((problem) => problem.severity === 'error').length
  const count = errors + problems.filter((problem) => problem.severity === 'warning').length
  if (!count) return null
  return (
    <span
      className={cn(
        'ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold leading-none text-white',
        errors ? 'bg-destructive' : 'bg-amber-500',
      )}
      aria-label={t('designer.problems.badge', { count })}
    >
      {count > 99 ? '99+' : count}
    </span>
  )
}
