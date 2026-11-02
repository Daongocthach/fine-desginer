import { TableProperties } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Label } from '@/common/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/common/components/ui/radio-group'
import { cn } from '@/utils/cn'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { SidebarPanelTitle } from '@/common/components/ui/sidebar-panel'
import { Spinner } from '@/common/components/ui/spinner'
import { AddLanguageMenu } from '@/features/projects/components/localization/AddLanguageMenu'
import { useProjectGlossary, useProjectLanguages } from '@/features/projects/hooks/useProjectLocalization'
import { useProjectLanguageActions } from '@/features/projects/hooks/useProjectLanguageActions'
import { getErrorMessage } from '@/services/api'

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
          <Badge variant="secondary" shape="pill" size="sm" className="px-2 py-0.5 text-muted-foreground tabular-nums">
            {languages.length}
          </Badge>
        </div>
        <AddLanguageMenu
          iconOnly
          existingLocales={new Set(languages.map((language) => language.locale.toLowerCase()))}
          disabled={!canEdit || actions.languagesPending || query.isLoading || Boolean(query.error)}
          pending={actions.languagesPending}
          onAdd={actions.addLanguage}
        />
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
          <RadioGroup
            aria-label={t('localization.defaultBadge')}
            value={languages.find((language) => language.isDefault)?.locale ?? ''}
            disabled={!canEdit || actions.languagesPending}
            onValueChange={(locale) => {
              const language = languages.find((item) => item.locale === locale)
              if (language && !language.isDefault)
                void actions.setDefaultLanguage(language.locale, language.displayName)
            }}
            className="gap-1"
          >
            {languages.map((language) => (
              <Label
                key={language.locale}
                className={cn(
                  'flex min-h-11 items-center gap-2 rounded-lg border px-2 py-2 transition-colors cursor-pointer',
                  language.isDefault ? 'border-primary/30 bg-primary/10' : 'border-transparent hover:bg-accent/70',
                )}
              >
                <RadioGroupItem value={language.locale} aria-label={language.displayName} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium">{language.displayName}</span>
                  <span className="block text-2xs font-normal text-muted-foreground tabular-nums">
                    {glossaryQuery.data
                      ? t('localization.glossary.termCount', {
                          count: glossaryQuery.data.filter((term) => Boolean(term.texts[language.locale]?.trim()))
                            .length,
                        })
                      : '—'}
                  </span>
                </span>
                <span className="text-2xs font-normal text-muted-foreground">{language.locale}</span>
                {language.isDefault && (
                  <Badge variant="secondary" size="sm">
                    {t('localization.defaultBadge')}
                  </Badge>
                )}
              </Label>
            ))}
          </RadioGroup>
        )}
      </div>
      <div className="shrink-0 border-t border-border p-3">
        <Button variant="outline" className="w-full gap-2" onClick={onEditTranslations}>
          <TableProperties className="size-4" aria-hidden="true" />
          {t('localization.editTranslations')}
        </Button>
      </div>
    </section>
  )
}
