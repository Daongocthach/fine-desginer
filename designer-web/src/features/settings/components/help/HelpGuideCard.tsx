import { Cable, FolderPlus, PenTool, Rocket, type LucideIcon } from 'lucide-react'
import { Card } from '@/common/components/ui/card'
import type { HelpGuide, HelpGuideId } from '../../types/support-content.types'

const GUIDE_ICONS: Record<HelpGuideId, LucideIcon> = {
  firstProject: FolderPlus,
  designScreen: PenTool,
  connectData: Cable,
  publishRun: Rocket,
}

/** A short numbered how-to. */
export function HelpGuideCard({ guide }: { guide: HelpGuide }) {
  const Icon = GUIDE_ICONS[guide.id]

  return (
    <Card className="flex h-full min-w-0 flex-col gap-4 p-5">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
        >
          <Icon size={20} />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-foreground">{guide.title}</h3>
          <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{guide.description}</p>
        </div>
      </div>
      <ol className="space-y-2.5">
        {guide.steps.map((step, index) => (
          <li key={step} className="flex gap-3 text-sm leading-5 text-foreground/90">
            <span
              aria-hidden="true"
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold tabular-nums text-muted-foreground"
            >
              {index + 1}
            </span>
            <span className="min-w-0">{step}</span>
          </li>
        ))}
      </ol>
    </Card>
  )
}
