import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import type { ProjectLanguage } from '../types'
import { translationCellKey, type TranslationGroup } from '../utils/translation-table.utils'
import { usePutTranslations } from './useProjectLocalization'

function omitKey(values: Record<string, string>, key: string) {
  const next = { ...values }
  delete next[key]
  return next
}

/**
 * Unsaved translation cells and their autosave. Saves of the same cell run in
 * order, and `closeGuardRef` tells the owner whether it may close without losing edits.
 */
export function useTranslationDrafts(projectId: string, canEdit: boolean, closeGuardRef?: MutableRefObject<boolean>) {
  const { t } = useTranslation()
  const putTranslations = usePutTranslations(projectId)
  const { mutateAsync: saveTranslations } = putTranslations
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [savingKeys, setSavingKeys] = useState<Set<string>>(() => new Set())
  const saveQueuesRef = useRef(new Map<string, Promise<void>>())
  const hasPendingChanges = Object.keys(drafts).length > 0 || savingKeys.size > 0

  useEffect(() => {
    if (closeGuardRef) closeGuardRef.current = !hasPendingChanges
  }, [closeGuardRef, hasPendingChanges])

  const setDraft = useCallback((key: string, value: string) => {
    setDrafts((current) => ({ ...current, [key]: value }))
  }, [])

  const saveCell = useCallback(
    async (group: TranslationGroup, language: ProjectLanguage, value: string) => {
      if (!canEdit) return
      const key = translationCellKey(group.widgetId, group.property, language.locale)
      // The default language is the widget's source text itself.
      const persisted = language.isDefault ? group.sourceValue : (group.rows.get(language.locale)?.value ?? '')
      if (value === persisted) {
        setDrafts((current) => omitKey(current, key))
        return
      }

      setSavingKeys((current) => new Set(current).add(key))
      const previous = saveQueuesRef.current.get(key) ?? Promise.resolve()
      const task = previous
        .catch(() => undefined)
        .then(async () => {
          await saveTranslations([
            { widgetId: group.widgetId, property: group.property, locale: language.locale, value },
          ])
          setDrafts((current) => (current[key] === value ? omitKey(current, key) : current))
        })
      saveQueuesRef.current.set(key, task)

      try {
        await task
      } catch (error) {
        toast.error(getErrorMessage(error, t('localization.toast.autosaveFailed')))
      } finally {
        if (saveQueuesRef.current.get(key) === task) {
          saveQueuesRef.current.delete(key)
          setSavingKeys((current) => {
            const next = new Set(current)
            next.delete(key)
            return next
          })
        }
      }
    },
    [canEdit, saveTranslations, t],
  )

  return { drafts, savingKeys, setDraft, saveCell }
}
