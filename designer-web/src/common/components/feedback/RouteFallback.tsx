import { useTranslation } from 'react-i18next'

/** Suspense fallback while a lazily loaded route chunk downloads. */
export function RouteFallback() {
  const { t } = useTranslation()
  return (
    <main
      role="status"
      aria-live="polite"
      className="grid min-h-screen min-h-dvh place-items-center bg-background text-sm text-muted-foreground"
    >
      {t('common.loadingScreen')}
    </main>
  )
}
