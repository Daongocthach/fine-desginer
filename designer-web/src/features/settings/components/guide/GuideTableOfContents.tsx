import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/cn'
import type { MarkdownHeading } from '../../utils/markdown-headings'

/** The id of the last heading scrolled past the top third of the screen. */
function useActiveHeading(headings: MarkdownHeading[]): string | undefined {
  const [active, setActive] = useState<string | undefined>(headings[0]?.id)

  useEffect(() => {
    const elements = headings
      .map((heading) => document.getElementById(heading.id))
      .filter((element): element is HTMLElement => element !== null)
    if (elements.length === 0 || typeof IntersectionObserver === 'undefined') return
    const visible = new Set<string>()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id)
          else visible.delete(entry.target.id)
        }
        const first = headings.find((heading) => visible.has(heading.id))
        if (first) setActive(first.id)
      },
      { rootMargin: '0px 0px -65% 0px' },
    )
    elements.forEach((element) => observer.observe(element))
    return () => observer.disconnect()
  }, [headings])

  return active
}

/** "On this page": the article's sections, following the reader's position. */
export function GuideTableOfContents({ headings }: { headings: MarkdownHeading[] }) {
  const { t } = useTranslation()
  const headingId = useId()
  const active = useActiveHeading(headings)
  if (headings.length < 2) return null

  const jump = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    window.history.replaceState(null, '', `#${id}`)
  }

  return (
    <nav aria-labelledby={headingId}>
      <h2 id={headingId} className="mb-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
        {t('settings.helpCenter.onThisPage')}
      </h2>
      <ol className="space-y-px border-l border-border">
        {headings.map((heading) => (
          <li key={heading.id}>
            <a
              href={`#${heading.id}`}
              onClick={(event) => {
                event.preventDefault()
                jump(heading.id)
              }}
              aria-current={heading.id === active ? 'location' : undefined}
              className={cn(
                '-ml-px block border-l-2 py-1 pl-3 text-xs leading-5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                heading.id === active
                  ? 'border-primary font-medium text-primary'
                  : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground',
              )}
            >
              {heading.title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  )
}
