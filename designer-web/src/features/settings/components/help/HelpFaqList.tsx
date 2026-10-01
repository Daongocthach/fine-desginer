import { useId } from 'react'
import { ChevronDown } from 'lucide-react'
import { Card } from '@/common/components/ui/card'
import type { HelpFaqCategory } from '../../types/support-content.types'

interface HelpFaqListProps {
  categories: HelpFaqCategory[]
  /** Opens every answer, e.g. while showing search results. */
  expanded: boolean
}

function FaqCategory({ category, expanded }: { category: HelpFaqCategory; expanded: boolean }) {
  const headingId = useId()

  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId} className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {category.title}
      </h3>
      <Card className="divide-y divide-border overflow-hidden">
        {category.items.map((item) => (
          <details key={item.id} className="group" open={expanded}>
            <summary className="flex cursor-pointer list-none items-start justify-between gap-4 px-5 py-3.5 text-sm font-medium text-foreground transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
              <span className="min-w-0">{item.question}</span>
              <ChevronDown
                size={16}
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180"
              />
            </summary>
            <p className="px-5 pb-4 text-sm leading-6 text-muted-foreground">{item.answer}</p>
          </details>
        ))}
      </Card>
    </section>
  )
}

/** Frequently asked questions as native disclosure widgets, grouped by topic. */
export function HelpFaqList({ categories, expanded }: HelpFaqListProps) {
  return (
    <div className="space-y-5">
      {categories.map((category) => (
        <FaqCategory key={category.id} category={category} expanded={expanded} />
      ))}
    </div>
  )
}
