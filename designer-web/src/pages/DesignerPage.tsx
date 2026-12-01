import { useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { useProject } from '@/features/projects/hooks'
import { ProjectDesignProvider } from '@/features/widgets/components/ProjectDesignProvider'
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

/**
 * Loads a screen and opens it in the designer, with a fresh designer store per
 * screen. While the next screen loads, the current editor stays on screen, so
 * switching screens (e.g. opening a code usage) does not flash a loading page.
 */
export default function DesignerPage() {
  const { screenId } = useParams<{ screenId: string }>()
  const { t } = useTranslation()
  const loaded = useLoadedDesign(screenId)

  if (loaded.error)
    return (
      <main role="alert" className="grid h-full w-full place-items-center bg-muted text-destructive">
        {getErrorMessage(loaded.error, t('designer.page.loadError'))}
      </main>
    )
  if (!loaded.design) return <DesignerLoading />

  const { screen, widgets } = loaded.design
  return (
    <DesignerProvider key={screen.id} initial={{ screen: toDesignerScreen(screen), widgets }}>
      <DesignerProjectDesign projectId={screen.projectId}>
        <DesignerWorkspace screenId={screen.id} />
      </DesignerProjectDesign>
    </DesignerProvider>
  )
}

/**
 * Opens the editor from freshly fetched data, never from cached copies: the
 * editor saves its whole widget list, so a stale start would undo changes made
 * elsewhere. The screen (with its design version) is fetched before the
 * widgets, so the version is never newer than the widgets it is paired with.
 * The last loaded design is kept until the next one is ready.
 */
function useLoadedDesign(screenId: string | undefined) {
  const queryClient = useQueryClient()
  const [design, setDesign] = useState<LoadedDesign | null>(null)
  const [error, setError] = useState<{ screenId: string; error: unknown } | null>(null)

  useEffect(() => {
    if (!screenId) return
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
        if (!cancelled) setDesign({ screen, widgets })
      } catch (caught) {
        if (!cancelled && !isAbortError(caught)) setError({ screenId, error: caught })
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [queryClient, screenId])

  if (!screenId) return { design: null, error: null }
  return {
    // A design of another screen is shown only while this one loads.
    design,
    error: error?.screenId === screenId ? error.error : null,
  }
}

/** The project's widget theme and styles for the canvas, thumbnails and the inspector (follows edits). */
function DesignerProjectDesign({ projectId, children }: { projectId: string; children: ReactNode }) {
  return <ProjectDesignProvider project={useProject(projectId).data}>{children}</ProjectDesignProvider>
}

function DesignerLoading() {
  const { t } = useTranslation()
  return (
    <main role="status" className="grid h-full w-full place-items-center bg-muted text-foreground/80">
      {t('designer.page.loading')}
    </main>
  )
}
