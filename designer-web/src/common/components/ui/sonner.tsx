import { Toaster as Sonner } from 'sonner'
import type { ComponentProps } from 'react'
import { toast, toastError } from './toast'

type ToasterProps = ComponentProps<typeof Sonner>

export function Toaster({ closeButton = true, ...props }: ToasterProps) {
  return (
    <Sonner
      className="toaster group"
      closeButton={closeButton}
      toastOptions={{
        classNames: {
          toast:
            'group toast group-[.toaster]:bg-card group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg',
          description: 'group-[.toast]:text-muted-foreground',
          actionButton: 'group-[.toast]:bg-primary group-[.toast]:text-primary-foreground',
          cancelButton: 'group-[.toast]:bg-muted group-[.toast]:text-muted-foreground',
        },
      }}
      {...props}
    />
  )
}

// Re-exported so the ~90 callers keep importing toast from this module.
// eslint-disable-next-line react-refresh/only-export-components
export { toast, toastError }
