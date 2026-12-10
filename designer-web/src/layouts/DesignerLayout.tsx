import { useEffect, type ReactNode } from 'react'

interface DesignerLayoutProps {
  children: ReactNode
  /** Bar under the workspace (the phone tab bar). */
  footer?: ReactNode
  /** Full-height bar on the left edge (the project activity bar). The header lives in the canvas column. */
  rail?: ReactNode
}

/** Class on <html> that applies the designer's compact UI tokens (globals.css). */
const DESIGNER_TYPE_SCALE_CLASS = 'designer-type-scale'

export function DesignerLayout({ children, footer, rail }: DesignerLayoutProps) {
  // On <html> rather than <main> so dialogs, menus and popovers (portaled to <body>) use it too.
  useEffect(() => {
    document.documentElement.classList.add(DESIGNER_TYPE_SCALE_CLASS)
    return () => document.documentElement.classList.remove(DESIGNER_TYPE_SCALE_CLASS)
  }, [])

  return (
    <main className="h-screen h-dvh max-h-dvh h-full w-full flex bg-background text-foreground overflow-hidden antialiased select-none">
      {rail}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex-1 flex min-h-0 overflow-hidden relative">{children}</div>
        {footer}
      </div>
    </main>
  )
}
