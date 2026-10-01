import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { DesignerWorkspace } from '@/features/designer/components/DesignerWorkspace'
import { DesignerProvider } from '@/features/designer/stores/designer.store'
import { toDesignerScreen } from '@/features/designer/utils/design-payload.utils'
import { useScreen } from '@/features/screens/hooks'
import { useScreenWidgets } from '@/features/widgets/hooks'
import { getErrorMessage } from '@/services/api'

/** Loads a screen and opens it in the designer, with a fresh designer store per screen. */
export default function DesignerPage() {
  const { t } = useTranslation()
  const { screenId } = useParams<{ screenId: string }>()
  const screenQuery = useScreen(screenId)
  const widgetsQuery = useScreenWidgets(screenId)
  const requestError = screenQuery.error ?? widgetsQuery.error

  if (requestError)
    return (
      <main
        role="alert"
        className="grid h-full w-full place-items-center bg-slate-100 text-rose-600 dark:bg-slate-950 dark:text-rose-300"
      >
        {getErrorMessage(requestError, t('designer.page.loadError'))}
      </main>
    )
  if (!screenId || !screenQuery.data || !widgetsQuery.data || screenQuery.data.id !== screenId)
    return (
      <main
        role="status"
        className="grid h-full w-full place-items-center bg-slate-100 text-slate-600 dark:bg-slate-950 dark:text-slate-400"
      >
        {t('designer.page.loading')}
      </main>
    )

  return (
    <DesignerProvider
      key={screenId}
      initial={{ screen: toDesignerScreen(screenQuery.data), widgets: widgetsQuery.data }}
    >
      <DesignerWorkspace screenId={screenId} />
    </DesignerProvider>
  )
}
