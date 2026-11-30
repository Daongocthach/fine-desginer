import { Plus, Upload } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'

interface ProjectsPageHeaderProps {
  /** Shown only for users allowed to create projects. */
  onCreate?: () => void
  /** Import a project package; shown only for users allowed to create projects. */
  onImport?: () => void
}

const buttonClassName = 'h-9 gap-1.5 rounded-lg px-3.5 text-pj-body font-medium shadow-sm'

/** Title, subtitle and the import / create buttons of the projects page. */
export function ProjectsPageHeader({ onCreate, onImport }: ProjectsPageHeaderProps) {
  const { t } = useTranslation()

  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-pj-title font-semibold tracking-tight text-pj-fg">{t('projects.title')}</h1>
        <p className="mt-0.5 text-xs text-pj-muted">{t('projects.pageSubtitle')}</p>
      </div>
      {(onCreate || onImport) && (
        <div className="flex items-center gap-2">
          {onImport && (
            <Button
              type="button"
              variant="outline"
              onClick={onImport}
              className={`${buttonClassName} border-pj-border bg-pj-surface text-pj-fg hover:bg-pj-hover hover:text-pj-fg`}
            >
              <Upload size={18} className="text-pj-fg-2" aria-hidden="true" />
              {t('projects.import.button')}
            </Button>
          )}
          {onCreate && (
            <Button
              type="button"
              onClick={onCreate}
              className={`${buttonClassName} bg-pj-accent text-primary-foreground hover:bg-pj-accent-hover active:scale-[0.98]`}
            >
              <Plus size={18} aria-hidden="true" />
              {t('projects.newProjectBtn')}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
