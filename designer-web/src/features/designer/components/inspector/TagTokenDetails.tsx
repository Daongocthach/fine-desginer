import { ArrowLeftRight, Unlink } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { formatTagReading } from '@/features/widgets/utils/tag-table.utils'
import { TOKEN_DECIMAL_OPTIONS } from '../../constants/inspector.constants'
import { useSimulatorTagValues } from '../../hooks/useSimulatorValues'
import type { TagOption } from '../../utils/tag-picker.utils'
import { CompactSelect } from './InspectorControls'

interface TagTokenDetailsProps {
  tagId: string
  tag?: TagOption
  /** Decimal places of the token; `undefined` hides the format row. */
  decimals?: number | null
  onDecimalsChange?: (decimals: number | null) => void
  /** Extra rows (e.g. read/write mode of a property binding). */
  children?: ReactNode
  onChangeTag: () => void
  onUnbind: () => void
  disabled?: boolean
}

/**
 * Small contextual menu of a linked variable token: what it reads (name,
 * current value, data type) and what can be done with it.
 */
export function TagTokenDetails({
  tagId,
  tag,
  decimals,
  onDecimalsChange,
  children,
  onChangeTag,
  onUnbind,
  disabled,
}: TagTokenDetailsProps) {
  const { t } = useTranslation()
  const reading = useSimulatorTagValues()[tagId]
  const decimalOptions = TOKEN_DECIMAL_OPTIONS.map((option) => ({
    value: option === null ? 'auto' : String(option),
    label:
      option === null
        ? t('designer.inspector.token.decimalsAuto')
        : t('designer.inspector.token.decimals', { count: option }),
  }))
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="min-w-0">
        <SimpleTooltip content={tag?.name ?? tagId}>
          <p className="truncate text-sm font-semibold text-foreground">{tag?.name ?? tagId}</p>
        </SimpleTooltip>
        {tag?.address && <p className="truncate font-mono text-3xs text-muted-foreground">{tag.address}</p>}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-2xs">
        <dt className="text-muted-foreground">{t('designer.inspector.token.currentValue')}</dt>
        <dd className="truncate text-right font-mono text-foreground">
          {reading ? formatTagReading(reading.value) : '—'}
        </dd>
        <dt className="text-muted-foreground">{t('designer.inspector.token.dataType')}</dt>
        <dd className="truncate text-right font-mono text-foreground">{tag?.dataType || '—'}</dd>
      </dl>
      {decimals !== undefined && onDecimalsChange && (
        <div className="flex flex-col gap-1">
          <span className="text-2xs font-medium text-primary/80">{t('designer.inspector.token.format')}</span>
          <CompactSelect
            label={t('designer.inspector.token.format')}
            value={decimals === null ? 'auto' : String(decimals)}
            options={decimalOptions}
            onChange={(next) => onDecimalsChange(next === 'auto' ? null : Number(next))}
            className="w-full"
          />
        </div>
      )}
      {children}
      <div className="-mx-1 flex flex-col border-t border-border/60 pt-1">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          disabled={disabled}
          onClick={onChangeTag}
          className="justify-start gap-2 font-normal"
        >
          <ArrowLeftRight className="size-3.5" aria-hidden="true" />
          {t('designer.inspector.token.changeTag')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          disabled={disabled}
          onClick={onUnbind}
          className="justify-start gap-2 font-normal text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          <Unlink className="size-3.5" aria-hidden="true" />
          {t('designer.textTemplate.unlink')}
        </Button>
      </div>
    </div>
  )
}
