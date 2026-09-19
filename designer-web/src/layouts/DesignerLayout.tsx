import type { ReactNode } from 'react'

interface DesignerLayoutProps {
  header: ReactNode
  children: ReactNode
}

export default function DesignerLayout({ header, children }: DesignerLayoutProps) {
  return (
    <main className="h-screen w-screen flex flex-col bg-background text-foreground overflow-hidden antialiased select-none">
      {header}
      <div className="flex-1 flex overflow-hidden relative">{children}</div>
    </main>
  )
}
