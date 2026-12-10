import { Star, TableProperties } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/cn'
import { Button } from '@/common/components/ui/button'
import { SidebarPanelTitle, SidebarRowAvatar } from '@/common/components/ui/sidebar-panel'
import { sidebarRowClass } from '@/common/components/ui/sidebar-panel.styles'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { Spinner } from '@/common/components/ui/spinner'
import { AddLanguageMenu } from '@/features/projects/components/localization/AddLanguageMenu'
import { useProjectGlossary, useProjectLanguages } from '@/features/projects/hooks/useProjectLocalization'
import { useProjectLanguageActions } from '@/features/projects/hooks/useProjectLanguageActions'
import { getErrorMessage } from '@/services/api'

/** Short code on the row avatar: the region for regional variants (zh-TW → TW), else the language (vi → VI). */
function localeBadge(locale: string): string {
  const parts = locale.split(/[-_]/)
  return (parts[parts.length - 1] || locale).slice(0, 3).toUpperCase()
}

interface ProjectLanguagesTabProps {
  projectId: string
  canEdit: boolean
  onEditTranslations: () => void
}

export function ProjectLanguagesTab({ projectId, canEdit, onEditTranslations }: ProjectLanguagesTabProps) {
  const { t } = useTranslation()
  const query = useProjectLanguages(projectId)
  const glossaryQuery = useProjectGlossary(projectId)
  const languages = query.data ?? []
  const actions = useProjectLanguageActions(projectId, languages, canEdit)

  return (
    <section className="flex h-full flex-col bg-card">
      <div className="flex min-h-13 shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <SidebarPanelTitle>{t('localization.title')}</SidebarPanelTitle>
          <span className="text-xs text-muted-foreground tabular-nums">{languages.length}</span>
        </div>
        <div className="flex shrink-0 items-center">
          <SimpleTooltip content={t('localization.editTranslations')}>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t('localization.editTranslations')}
              onClick={onEditTranslations}
              className="text-muted-foreground hover:text-foreground"
            >
              <TableProperties className="size-4" aria-hidden="true" />
            </Button>
          </SimpleTooltip>
          <AddLanguageMenu
            iconOnly
            existingLocales={new Set(languages.map((language) => language.locale.toLowerCase()))}
            disabled={!canEdit || actions.languagesPending || query.isLoading || Boolean(query.error)}
            pending={actions.languagesPending}
            onAdd={actions.addLanguage}
          />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2 pb-8">
        {glossaryQuery.error && (
          <div role="alert" className="mb-2 space-y-2">
            <p className="text-destructive">
              {getErrorMessage(glossaryQuery.error, t('localization.glossary.loadError'))}
            </p>
            <Button variant="outline" size="sm" onClick={() => void glossaryQuery.refetch()}>
              {t('localization.retry')}
            </Button>
          </div>
        )}
        {query.isLoading ? (
          <div role="status" className="flex items-center gap-2 text-muted-foreground">
            <Spinner />
            {t('localization.loading')}
          </div>
        ) : query.error ? (
          <div role="alert" className="space-y-2">
            <p className="text-destructive">{getErrorMessage(query.error, t('localization.loadError'))}</p>
            <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
              {t('localization.retry')}
            </Button>
          </div>
        ) : (
          <ul aria-label={t('localization.title')} className="space-y-0.5">
            {languages.map((language) => {
              const words = glossaryQuery.data
                ? t('localization.glossary.termCount', {
                    count: glossaryQuery.data.filter((term) => Boolean(term.texts[language.locale]?.trim())).length,
                  })
                : '—'
              return (
                <li
                  key={language.locale}
                  aria-current={language.isDefault ? 'true' : undefined}
                  className={cn('group flex items-center gap-1 pr-2', sidebarRowClass(false))}
                >
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={onEditTranslations}
                    aria-label={t('localization.editTranslationsOf', { name: language.displayName })}
                    className="h-auto min-w-0 flex-1 justify-start gap-2.5 px-2 py-2 text-left font-normal hover:bg-transparent active:scale-100"
                  >
                    <SidebarRowAvatar
                      className={cn('text-2xs font-semibold', !language.isDefault && 'bg-muted text-muted-foreground')}
                    >
                      {localeBadge(language.locale)}
                    </SidebarRowAvatar>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-foreground">
                        {language.displayName}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground tabular-nums">
                        {language.isDefault && (
                          <span className="font-medium text-primary">{t('localization.defaultBadge')} · </span>
                        )}
                        {words} · {language.locale}
                      </span>
                    </span>
                  </Button>
                  {language.isDefault ? (
                    <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center">
                      <Star className="size-3.5 fill-primary text-primary" />
                    </span>
                  ) : (
                    canEdit && (
                      <SimpleTooltip content={t('localization.setDefault')}>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          disabled={actions.languagesPending}
                          aria-label={t('localization.setDefaultTitle', { name: language.displayName })}
                          onClick={() => void actions.setDefaultLanguage(language.locale, language.displayName)}
                          className="shrink-0 text-muted-foreground opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 hover:text-primary [@media(hover:none)]:opacity-100"
                        >
                          <Star className="size-3.5" />
                        </Button>
                      </SimpleTooltip>
                    )
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
