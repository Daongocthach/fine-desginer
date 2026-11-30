import * as React from 'react'
import { cn } from '@/utils/cn'
import { DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './dialog'

const SIZE_CLASS = {
  sm: 'max-w-[480px]',
  md: 'max-w-[560px]',
  lg: 'max-w-[650px]',
} as const

export interface FormDialogContentProps {
  title: React.ReactNode
  /** Line under the title; hidden from view (kept for screen readers) when `headerExtra` replaces it. */
  description?: React.ReactNode
  /** Extra header content under the title, e.g. the avatar of the edited record. */
  headerExtra?: React.ReactNode
  /** Right-aligned footer actions (Cancel, Submit). */
  footer: React.ReactNode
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
      <div className={cn('max-h-[calc(100vh-14rem)] space-y-5 overflow-y-auto px-8 py-6', bodyClassName)}>
        {children}
      </div>
      <DialogFooter className="items-center gap-3 border-t border-border px-8 py-5 sm:gap-3 sm:space-x-0">
        {footerStart && <div className="mr-auto">{footerStart}</div>}
        {footer}
      </DialogFooter>
    </>
  )

  return (
    <DialogContent className={cn('gap-0 overflow-hidden p-0', SIZE_CLASS[size], className)}>
      <DialogHeader className="space-y-1 border-b border-border px-8 pb-5 pr-14 pt-7">
        <DialogTitle className="text-2xl font-semibold tracking-tight">{title}</DialogTitle>
        {description && (
          <DialogDescription className={cn(headerExtra && 'sr-only')}>{description}</DialogDescription>
        )}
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
