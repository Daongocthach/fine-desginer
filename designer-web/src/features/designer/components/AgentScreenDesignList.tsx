import { useTranslation } from 'react-i18next'
import type { AgentScreenDesign } from '@/features/designer/types'

/** Other screens a proposal changes, with their change counts. */
export function AgentScreenDesignList({ designs }: { designs: AgentScreenDesign[] }) {
  const { t } = useTranslation()
  return (
    <section className="rounded-md border border-border p-2 text-xs">
      <p className="font-medium">{t('designer.agent.screens.otherTitle', { count: designs.length })}</p>
      <ul className="mt-1 space-y-0.5">
        {designs.map((design) => (
          <li key={design.screenId} className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate">{design.name}</span>
            {design.pending && <span className="text-success">{t('designer.agent.screens.newScreen')}</span>}
            <span className="shrink-0 tabular-nums text-muted-foreground">
              {t('designer.agent.screens.changes', { count: design.operations.length })}
            </span>
          </li>
        ))}
      </ul>
      {designs.some((design) => design.warnings.length > 0) && (
        <ul className="mt-1 max-h-20 overflow-auto text-warning">
          {designs.flatMap((design) =>
            design.warnings.map((warning, index) => (
              <li key={`${design.screenId}-${index}`}>{`${design.name}: ${warning}`}</li>
            )),
          )}
        </ul>
      )}
    </section>
  )
}
