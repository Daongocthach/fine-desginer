import { useEffect, type ReactNode } from 'react'

interface DesignerLayoutProps {
  header: ReactNode
  children: ReactNode
  /** Bar under the workspace (the phone tab bar). */
  footer?: ReactNode
}

/** Class on <html> that switches to the designer's larger type scale (globals.css). */
const DESIGNER_TYPE_SCALE_CLASS = 'designer-type-scale'

export function DesignerLayout({ header, children, footer }: DesignerLayoutProps) {
  // On <html> rather than <main> so dialogs, menus and popovers (portaled to <body>) use it too.
  useEffect(() => {
    document.documentElement.classList.add(DESIGNER_TYPE_SCALE_CLASS)
    return () => document.documentElement.classList.remove(DESIGNER_TYPE_SCALE_CLASS)
  }, [])

  return (
    <main className="h-screen h-dvh max-h-dvh h-full w-full flex flex-col bg-background text-foreground overflow-hidden antialiased select-none">
      {header}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">{children}</div>
      {footer}
    </main>
  )
}
