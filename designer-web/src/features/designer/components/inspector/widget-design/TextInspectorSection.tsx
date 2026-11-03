import { useId, type ReactNode } from 'react'

export function TextInspectorSection({
  title,
  children,
  content = false,
}: {
  title: string
  children: ReactNode
  content?: boolean
}) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="text-inspector-section">
      <h3 id={id} className={content ? 'sr-only' : undefined}>
        {title}
      </h3>
      <div className="space-y-3">{children}</div>
    </section>
  )
}
