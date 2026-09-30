import { useMemo } from 'react'
import type { TagValueSnapshot } from '@/features/designer/binding-values'
import type { ProjectLanguage, WidgetTranslation } from '@/features/projects/project-localization.types'
import { useScreen } from '@/features/screens/use-screens'
import WidgetRenderer from '@/features/widgets/common/WidgetRenderer'
import { useScreenWidgets } from '@/features/widgets/use-widgets'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { localizeWidgets } from '@/utils/project-localization'

interface RuntimePopupDialogProps {
  popupScreenId?: string
  projectId: string
  locale?: string
  languages: ProjectLanguage[]
  translations: WidgetTranslation[]
  values: TagValueSnapshot
  onLocaleChange?: (locale: string) => void
  onNavigate: (screenId: string) => void
  onOpenPopup: (screenId: string) => void
  onClose: () => void
  screens?: import('../screen.types').Screen[]
  widgetsByScreen?: Record<string, import('@/features/designer/designer.types').DesignerWidget[]>
}

export default function RuntimePopupDialog({
  popupScreenId,
  projectId,
  locale,
  languages,
  translations,
  values,
  onLocaleChange,
  onNavigate,
  onOpenPopup,
  onClose,
  screens,
  widgetsByScreen,
}: RuntimePopupDialogProps) {
  const screenQuery = useScreen(screens ? undefined : popupScreenId)
  const widgetsQuery = useScreenWidgets(widgetsByScreen ? undefined : popupScreenId)
  const screen = screens?.find((item) => item.id === popupScreenId) ?? screenQuery.data
  const defaultLocale = languages.find((language) => language.isDefault)?.locale ?? languages[0]?.locale
  const widgets = useMemo(() => {
    const source = popupScreenId ? (widgetsByScreen?.[popupScreenId] ?? widgetsQuery.data ?? []) : []
    return locale && defaultLocale ? localizeWidgets(source, translations, locale, defaultLocale) : source
  }, [defaultLocale, locale, popupScreenId, translations, widgetsByScreen, widgetsQuery.data])
  const error = screenQuery.error ?? widgetsQuery.error
  const invalidPopup = screen && (screen.projectId !== projectId || (screen.type as string) !== 'POPUP')

  return (
    <Dialog open={Boolean(popupScreenId)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] w-auto max-w-[calc(100vw-2rem)] gap-0 overflow-auto rounded-md border-border bg-card p-0 shadow-2xl"
        style={
          screen
            ? { width: Math.min(screen.width, typeof window === 'undefined' ? screen.width : window.innerWidth - 32) }
            : undefined
        }
      >
        <DialogTitle className="sr-only">{screen?.name ?? 'Popup'}</DialogTitle>
        <DialogDescription className="sr-only">Nội dung popup của màn hình HMI.</DialogDescription>
        {error || invalidPopup ? (
          <div
            role="alert"
            className="grid min-h-40 min-w-80 place-items-center p-8 text-center text-sm text-destructive"
          >
            {invalidPopup
              ? 'Đích được chọn không phải popup của dự án hiện tại.'
              : error instanceof Error
                ? error.message
                : 'Không thể tải popup.'}
          </div>
        ) : !screen || (!widgetsByScreen && widgetsQuery.isLoading) ? (
          <div className="grid min-h-40 min-w-80 place-items-center p-8 text-sm text-muted-foreground">
            Đang tải popup…
          </div>
        ) : (
          <div
            className="relative shrink-0 overflow-hidden"
            style={{ width: screen.width, height: screen.height, backgroundColor: screen.background || '#ffffff' }}
          >
            {widgets.map((widget) => (
              <div
                key={widget.id}
                style={{
                  position: 'absolute',
                  left: widget.x,
                  top: widget.y,
                  width: widget.width,
                  height: widget.height,
                  transform: `rotate(${widget.rotation}deg)`,
                  zIndex: widget.zIndex,
                }}
              >
                <WidgetRenderer
                  projectId={projectId}
                  runtime
                  locale={locale}
                  projectLanguages={languages}
                  onLocaleChange={onLocaleChange}
                  widget={widget}
                  values={values}
                  onNavigate={onNavigate}
                  onOpenPopup={onOpenPopup}
                  onClosePopup={onClose}
                />
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
