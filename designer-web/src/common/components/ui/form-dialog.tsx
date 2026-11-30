import * as React from 'react'
import { cn } from '@/utils/cn'
import { DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './dialog'

const SIZE_CLASS = {
  sm: 'max-w-[480px]',
  md: 'max-w-[560px]',
  lg: 'max-w-[600px]',
} as const

export interface FormDialogContentProps {
  title: React.ReactNode
  /** Line under the title; hidden from view (kept for screen readers) when `headerExtra` replaces it. */
  description?: React.ReactNode
  /** Extra header content under the title, e.g. the avatar of the edited record. */
  headerExtra?: React.ReactNode
  /** Right-aligned footer actions (Cancel, Submit); omit for a popup without footer. */
  footer?: React.ReactNode
  /** Left-aligned footer action, e.g. "Reset password". */
  footerStart?: React.ReactNode
  /** When given, the body and footer are wrapped in a `<form>` (submit button inside `footer` works). */
  onSubmit?: React.FormEventHandler<HTMLFormElement>
  size?: keyof typeof SIZE_CLASS
  className?: string
  bodyClassName?: string
  children: React.ReactNode
}

/**
 * System popup style (Stitch "Tạo dự án mới" / "Thêm người dùng"): bordered header with title and
 * subtitle, scrollable body, bordered footer. Place inside `<Dialog>`.
 */
export function FormDialogContent({
  title,
  description,
  headerExtra,
  footer,
  footerStart,
  onSubmit,
  size = 'lg',
  className,
  bodyClassName,
  children,
}: FormDialogContentProps) {
  const body = (
    <>
      <div className={cn('max-h-[calc(100vh-12rem)] space-y-4 overflow-y-auto px-6 py-5', bodyClassName)}>
        {children}
      </div>
      {(footer || footerStart) && (
        <DialogFooter className="items-center gap-2 border-t border-border px-6 py-4 sm:gap-2 sm:space-x-0">
          {footerStart && <div className="mr-auto">{footerStart}</div>}
          {footer}
        </DialogFooter>
      )}
    </>
  )

  return (
    <DialogContent className={cn('gap-0 overflow-hidden p-0', SIZE_CLASS[size], className)}>
      <DialogHeader className="space-y-1 border-b border-border px-6 pb-4 pr-12 pt-5">
        <DialogTitle className="text-lg font-semibold leading-6 tracking-tight">{title}</DialogTitle>
        {description && <DialogDescription className={cn(headerExtra && 'sr-only')}>{description}</DialogDescription>}
        {headerExtra && <div className="pt-2">{headerExtra}</div>}
      </DialogHeader>
      {onSubmit ? (
        <form onSubmit={onSubmit} noValidate>
          {body}
        </form>
      ) : (
        body
      )}
    </DialogContent>
  )
}

/** "12/60" counter shown under a text field (pass as its `hint`). */
export function CharCount({ value, max }: { value: string | undefined; max: number }) {
  return (
    <span className="block text-right tabular-nums">
      {value?.length ?? 0}/{max}
    </span>
  )
}
