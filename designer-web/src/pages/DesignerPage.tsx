import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { DesignerWorkspace } from '@/features/designer/components/DesignerWorkspace'
import { DesignerProvider } from '@/features/designer/stores/designer.store'
import { toDesignerScreen } from '@/features/designer/utils/design-payload.utils'
import { screenKeys } from '@/features/screens/screens.keys'
import { getScreen } from '@/features/screens/services'
import type { Screen } from '@/features/screens/types'
import { listScreenWidgets } from '@/features/widgets/services'
import type { DesignerWidget } from '@/features/widgets/types'
import { widgetKeys } from '@/features/widgets/widgets.keys'
import { getErrorMessage, isAbortError } from '@/services/api'

interface LoadedDesign {
  screen: Screen
  widgets: DesignerWidget[]
}

/** Loads a screen and opens it in the designer, with a fresh designer store per screen. */
export default function DesignerPage() {
  const { screenId } = useParams<{ screenId: string }>()
  return screenId ? <DesignerScreenLoader key={screenId} screenId={screenId} /> : <DesignerLoading />
}

/**
 * Opens the editor from freshly fetched data, never from cached copies: the
 * editor saves its whole widget list, so a stale start would undo changes made
 * elsewhere. The screen (with its design version) is fetched before the
 * widgets, so the version is never newer than the widgets it is paired with.
 */
function DesignerScreenLoader({ screenId }: { screenId: string }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [loaded, setLoaded] = useState<LoadedDesign | null>(null)
  const [error, setError] = useState<unknown>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const screen = await queryClient.fetchQuery({
          queryKey: screenKeys.detail(screenId),
          queryFn: ({ signal }) => getScreen(screenId, signal),
          staleTime: 0,
        })
        const widgets = await queryClient.fetchQuery({
          queryKey: widgetKeys.screen(screenId),
          queryFn: ({ signal }) => listScreenWidgets(screenId, signal),
          staleTime: 0,
        })
        if (!cancelled) setLoaded({ screen, widgets })
      } catch (caught) {
        if (!cancelled && !isAbortError(caught)) setError(caught)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [queryClient, screenId])

  if (error)
    return (
      <main
        role="alert"
        className="grid h-full w-full place-items-center bg-slate-100 text-rose-600 dark:bg-slate-950 dark:text-rose-300"
      >
        {getErrorMessage(error, t('designer.page.loadError'))}
      </main>
    )
  if (!loaded) return <DesignerLoading />

  return (
    <DesignerProvider initial={{ screen: toDesignerScreen(loaded.screen), widgets: loaded.widgets }}>
      <DesignerWorkspace screenId={screenId} />
    </DesignerProvider>
  )
}

function DesignerLoading() {
  const { t } = useTranslation()
  return (
    <main
      role="status"
      className="grid h-full w-full place-items-center bg-slate-100 text-slate-600 dark:bg-slate-950 dark:text-slate-400"
    >
      {t('designer.page.loading')}
    </main>
  )
}
