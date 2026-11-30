import { Check } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/common/components/ui/alert-dialog'
import { WidgetWriteGuardContext, type RequestWidgetWrite, type WidgetWriteRequest } from '../hooks/useWidgetWriteGuard'

interface PendingRequest {
  request: WidgetWriteRequest
  resolve: (granted: boolean) => void
}

/**
 * Asks the operator to confirm widget writes that require it (preview and
 * runtime). One question at a time: a new request while the dialog is open
 * cancels the previous one.
 */
export function WidgetWriteGuardProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const [pending, setPending] = useState<PendingRequest | null>(null)
  const pendingRef = useRef<PendingRequest | null>(null)

  const settle = useCallback((granted: boolean) => {
    const current = pendingRef.current
    pendingRef.current = null
    setPending(null)
    current?.resolve(granted)
  }, [])

  const requestWrite = useCallback<RequestWidgetWrite>((request) => {
    if (request.confirm !== true) return Promise.resolve(true)
    return new Promise<boolean>((resolve) => {
      pendingRef.current?.resolve(false)
      const next = { request, resolve }
      pendingRef.current = next
      setPending(next)
    })
  }, [])

  // Leaving the page cancels an open question.
  useEffect(
    () => () => {
      pendingRef.current?.resolve(false)
      pendingRef.current = null
    },
    [],
  )

  const message = pending?.request.message?.trim()
  return (
    <WidgetWriteGuardContext.Provider value={requestWrite}>
      {children}
      <AlertDialog open={Boolean(pending)} onOpenChange={(open) => !open && settle(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{pending?.request.title?.trim() || t('widgets.write.confirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {message ||
                (pending?.request.value === undefined
                  ? t('widgets.write.confirmRunDefault', { name: pending?.request.name ?? '' })
                  : t('widgets.write.confirmDefault', {
                      name: pending?.request.name ?? '',
                      value: String(pending?.request.value ?? ''),
                    }))}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{pending?.request.cancelLabel?.trim() || t('widgets.write.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => settle(true)}>
              <Check size={16} aria-hidden="true" />
              {pending?.request.confirmLabel?.trim() || t('widgets.write.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </WidgetWriteGuardContext.Provider>
  )
}
