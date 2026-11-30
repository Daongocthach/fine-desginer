import { useCallback, useMemo } from 'react'
import { toast } from '@/common/components/ui/sonner'
import { useTranslation } from 'react-i18next'
import { useSaveWidgetStyles } from '@/features/projects/hooks/useProjectWidgetStyles'
import { useWidgetStyles } from '@/features/widgets/hooks/useProjectDesign'
import type { ProjectWidgetStyle, WidgetConfig } from '@/features/widgets/types'
import { captureStyleConfig, newWidgetStyleId, styleWithOverrides } from '@/features/widgets/utils/widget-style.utils'
import { getErrorMessage } from '@/services/api'

/** Named widget styles of the open project and the edits the designer makes to them. */
export function useWidgetStyleEditor(projectId: string | undefined) {
  const { t } = useTranslation()
  const styles = useWidgetStyles()
  const save = useSaveWidgetStyles(projectId)
  const { mutateAsync } = save

  const commit = useCallback(
    async (next: ProjectWidgetStyle[]) => {
      try {
        await mutateAsync(next)
        return true
      } catch (error) {
        toast.error(getErrorMessage(error, t('designer.widgetStyles.saveFailed')))
        return false
      }
    },
    [mutateAsync, t],
  )

  return useMemo(
    () => ({
      styles,
      saving: save.isPending,
      stylesOfType: (type: string) => styles.filter((style) => style.type === type.toUpperCase()),
      /** New style from the widget's own look; resolves to it, or undefined when saving failed. */
      create: async (name: string, type: string, config: WidgetConfig) => {
        const style: ProjectWidgetStyle = {
          id: newWidgetStyleId(),
          name: name.trim(),
          type: type.toUpperCase(),
          config: captureStyleConfig(config),
        }
        return (await commit([...styles, style])) ? style : undefined
      },
      /** Folds a widget's overrides into its style (every widget using it follows). */
      updateFrom: (style: ProjectWidgetStyle, config: WidgetConfig) =>
        commit(styles.map((item) => (item.id === style.id ? styleWithOverrides(item, config) : item))),
      rename: (id: string, name: string) =>
        commit(styles.map((item) => (item.id === id ? { ...item, name: name.trim() } : item))),
      remove: (id: string) => commit(styles.filter((item) => item.id !== id)),
    }),
    [styles, save.isPending, commit],
  )
}
