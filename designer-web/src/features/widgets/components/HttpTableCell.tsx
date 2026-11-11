import { cn } from '@/utils/cn'
import type { HttpTableCellView } from '../utils/http-table.utils'

// Badge colours mix the status colour with the screen text colour, so they stay readable on light and dark screens.
const BADGE = 'inline-flex items-center rounded-sm border px-[0.55em] py-[0.25em] font-mono text-[0.85em] font-bold leading-none'
const TONE_CLASS = {
  ok: 'border-[color-mix(in_oklab,var(--hmi-ok)_55%,transparent)] bg-[color-mix(in_oklab,var(--hmi-ok)_14%,transparent)] text-[color-mix(in_oklab,var(--hmi-ok),var(--hmi-text)_30%)]',
  bad: 'border-[color-mix(in_oklab,var(--hmi-bad)_55%,transparent)] bg-[color-mix(in_oklab,var(--hmi-bad)_14%,transparent)] text-[color-mix(in_oklab,var(--hmi-bad),var(--hmi-text)_30%)]',
}
const INFO_BADGE =
  'border-[color-mix(in_oklab,var(--hmi-info),var(--hmi-text)_25%)] bg-[color-mix(in_oklab,var(--hmi-info)_12%,transparent)] text-[color-mix(in_oklab,var(--hmi-info),var(--hmi-text)_50%)]'

/** One cell of an HTTP_TABLE: the value, an optional second line, a status pill or badges. */
export function HttpTableCell({ view }: { view: HttpTableCellView }) {
  if (view.tone) return <span className={cn(BADGE, TONE_CLASS[view.tone])}>{view.text}</span>
  if (view.badges) {
    return (
      <span className="flex flex-wrap gap-[0.4em]">
        {view.badges.map((badge) => (
          <span key={badge} className={cn(BADGE, INFO_BADGE)}>
            {badge}
          </span>
        ))}
      </span>
    )
  }
  if (view.text === '—' && view.subText === undefined) {
    return <span className="text-hmi-text-muted">{view.text}</span>
  }
  return (
    <span className="flex min-w-0 flex-col">
      <span className={cn('truncate', view.subText !== undefined && 'font-bold')}>{view.text}</span>
      {view.subText !== undefined && (
        <span className="mt-[0.15em] truncate text-[0.85em] font-normal text-hmi-text-muted">{view.subText}</span>
      )}
    </span>
  )
}
