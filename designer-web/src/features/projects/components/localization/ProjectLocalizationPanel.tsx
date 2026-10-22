import { useMemo, type MutableRefObject } from 'react'
import { Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { getErrorMessage } from '@/services/api'
import { useProjectLanguageActions } from '../../hooks/useProjectLanguageActions'
import { useProjectLanguages } from '../../hooks/useProjectLocalization'
import type { ProjectLanguage } from '../../types'
import { AddLanguageMenu } from './AddLanguageMenu'
import { GlossaryPanel, type GlossaryFocusRequest } from './GlossaryPanel'

const NO_LANGUAGES: ProjectLanguage[] = []

interface ProjectLocalizationPanelProps {
  projectId: string
  canEdit: boolean
  onClose?: () => void
  /** Set to false while glossary terms are unsaved, so the owner can keep the panel open. */
  closeGuardRef?: MutableRefObject<boolean>
  /** Term to show when the panel opens (a `{t.key}` clicked in a widget text). */
  focusRequest?: GlossaryFocusRequest | null
  onAttachKey?: (key: string, texts: Record<string, string>) => void
  attachDisabledReason?: string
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
  focusRequest,
  onAttachKey,
  attachDisabledReason,
}: ProjectLocalizationPanelProps) {
  const { t } = useTranslation()
  const languagesQuery = useProjectLanguages(projectId)
  const languages = languagesQuery.data ?? NO_LANGUAGES
  const actions = useProjectLanguageActions(projectId, languages, canEdit)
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
    <GlossaryPanel
      projectId={projectId}
      languages={languages}
      canEdit={canEdit}
      closeGuardRef={closeGuardRef}
      onClose={onClose}
      focusRequest={focusRequest}
      onAttachKey={onAttachKey}
      attachDisabledReason={attachDisabledReason}
      toolbarEnd={
        <AddLanguageMenu
          existingLocales={existingLocales}
          disabled={!canEdit || actions.languagesPending}
          pending={actions.languagesPending}
          onAdd={actions.addLanguage}
        />
      }
      languagesPending={actions.languagesPending}
      onSetDefaultLanguage={(language) => void actions.setDefaultLanguage(language.locale, language.displayName)}
      onRemoveLanguage={(language) => void actions.removeLanguage(language.locale, language.displayName)}
    />
  )
}
