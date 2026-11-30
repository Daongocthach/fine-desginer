import { toast as sonnerToast, type ExternalToast } from 'sonner'
import { alertError } from '@/common/components/feedback/confirm.store'

/**
 * App toast: success / info / loading stay as toasts; errors open an alert dialog instead
 * (`ConfirmDialogHost` must be mounted). Import `toast` from here, never from 'sonner'.
 */
const toast = Object.assign((...args: Parameters<typeof sonnerToast>) => sonnerToast(...args), sonnerToast, {
  error: (message: unknown, data?: ExternalToast) => {
    const text = typeof message === 'string' ? message : String(message ?? '')
    const description = typeof data?.description === 'string' ? data.description : ''
    void alertError(description ? `${text}\n${description}` : text)
    return data?.id ?? text
  },
}) as typeof sonnerToast

/**
 * Plain error toast, for frequent background failures where a blocking alert would get in the way
 * (designer autosave, tag writes). Everything else uses `toast.error` (alert dialog).
 */
const toastError = (message: string, data?: ExternalToast) => sonnerToast.error(message, data)

export { toast, toastError }
