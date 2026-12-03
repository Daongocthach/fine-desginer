import { useTranslation } from 'react-i18next'
import { TableCell } from '@/common/components/ui/table'
import type { TagValueState } from '@/features/tags/types'
import { LIVE_VALUE_MAX_DECIMALS } from '@/features/tags/utils/tag-values.utils'
import { cn } from '@/utils/cn'
import { formatModbusValue, modbusQualityLabel, modbusQualityTone } from '../../utils/modbus-messages.utils'

const QUALITY_DOT = {
  good: 'bg-success',
  uncertain: 'bg-warning',
  bad: 'bg-destructive',
  none: 'bg-muted-foreground/40',
} as const

const QUALITY_TEXT = {
  good: 'text-success',
  uncertain: 'text-warning',
  bad: 'text-destructive',
  none: 'text-muted-foreground',
} as const

/** Live value (at most 2 decimals) and quality of a tag; a new row has no reading yet. */
export function LiveCells({ reading, unit, draft }: { reading?: TagValueState; unit?: string; draft?: boolean }) {
  const { t, i18n } = useTranslation()
  const tone = modbusQualityTone(reading?.quality)
  const hasValue = reading?.value !== undefined && reading?.value !== null
  return (
    <>
      <TableCell className="px-3 py-2.5 text-right align-top whitespace-nowrap">
        <span
          className={cn(
            'font-mono text-xs tabular-nums',
            hasValue ? 'font-medium text-foreground' : 'text-muted-foreground',
          )}
        >
          {formatModbusValue(reading?.value, i18n.language, LIVE_VALUE_MAX_DECIMALS)}
        </span>
        {unit && hasValue && <span className="ml-1 text-xs text-muted-foreground">{unit}</span>}
      </TableCell>
      <TableCell className="px-3 py-2.5 align-top">
        {draft ? (
          <span className="text-xs text-muted-foreground">{t('modbus.manager.unsavedRow')}</span>
        ) : (
          <span
            className={cn('inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap', QUALITY_TEXT[tone])}
          >
            <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', QUALITY_DOT[tone])} />
            {modbusQualityLabel(t, reading?.quality)}
          </span>
        )}
      </TableCell>
    </>
  )
}
