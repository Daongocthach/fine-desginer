import { useMemo, useState, type MutableRefObject } from 'react'
import { Loader2, Search, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'
import { useProjectLanguageActions } from '../../hooks/useProjectLanguageActions'
import { useProjectLanguages } from '../../hooks/useProjectLocalization'
import type { ProjectLanguage } from '../../types'
import { AddLanguageMenu } from './AddLanguageMenu'
import { GlossaryPanel } from './GlossaryPanel'

const NO_LANGUAGES: ProjectLanguage[] = []

interface ProjectLocalizationPanelProps {
  projectId: string
  canEdit: boolean
  onClose?: () => void
  /** Set to false while glossary terms are unsaved, so the owner can keep the panel open. */
  closeGuardRef?: MutableRefObject<boolean>
}

/**
 * Languages of a project and its glossary. Widgets do not get their own rows:
 * a widget text uses a term by writing `{t.key}`.
 */
export function ProjectLocalizationPanel({
  projectId,
  canEdit,
  onClose,
  closeGuardRef,
}: ProjectLocalizationPanelProps) {
  const { t } = useTranslation()
  const languagesQuery = useProjectLanguages(projectId)
  const languages = languagesQuery.data ?? NO_LANGUAGES
  const actions = useProjectLanguageActions(projectId, languages, canEdit)
  const [search, setSearch] = useState('')

  const existingLocales = useMemo(
    () => new Set(languages.map((language) => language.locale.toLowerCase())),
    [languages],
  )

  if (languagesQuery.isLoading) {
    return (
      <div className="grid h-full place-items-center bg-background text-sm text-muted-foreground" role="status">
        <div className="flex items-center gap-2.5">
          <Loader2 size={18} className="animate-spin text-primary" aria-hidden="true" />
          <span>{t('localization.loading')}</span>
        </div>
      </div>
    )
  }

  if (languagesQuery.error) {
    return (
      <div className="grid h-full place-items-center bg-background p-6 text-center" role="alert">
        <div>
          <p className="text-sm font-medium text-destructive">
            {getErrorMessage(languagesQuery.error, t('localization.loadError'))}
          </p>
          <Button className="mt-3.5" variant="outline" size="sm" onClick={() => void languagesQuery.refetch()}>
            {t('localization.retry')}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col bg-background text-foreground">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-card px-6">
        <h2 className="text-base font-semibold tracking-tight text-foreground">{t('localization.title')}</h2>

        {onClose && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="h-8 w-8 rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            onClick={onClose}
            aria-label={t('localization.close')}
            title={t('localization.closeHint')}
          >
            <X size={16} />
          </Button>
        )}
      </header>

      <div className="shrink-0 border-b border-border bg-muted/20 px-6 py-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="relative min-w-[280px] max-w-md flex-1">
            <Input
              label={t('localization.glossary.searchLabel')}
              startIcon={<Search size={15} />}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('localization.glossary.searchPlaceholder')}
              className={cn('text-xs', search && 'pr-8')}
            />
            {search && (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => setSearch('')}
                aria-label={t('common.clearSearch')}
                title={t('common.clearSearch')}
                className="absolute bottom-1 right-1 h-7 w-7 text-muted-foreground hover:text-foreground"
              >
                <X size={13} />
              </Button>
            )}
          </div>

          <AddLanguageMenu
            existingLocales={existingLocales}
            disabled={!canEdit || actions.languagesPending}
            pending={actions.languagesPending}
            onAdd={actions.addLanguage}
          />
        </div>
      </div>

      <GlossaryPanel
        projectId={projectId}
        languages={languages}
        canEdit={canEdit}
        closeGuardRef={closeGuardRef}
        search={search}
        languagesPending={actions.languagesPending}
        onSetDefaultLanguage={(language) => void actions.setDefaultLanguage(language.locale, language.displayName)}
        onRemoveLanguage={(language) => void actions.removeLanguage(language.locale, language.displayName)}
      />
    </div>
  )
}
