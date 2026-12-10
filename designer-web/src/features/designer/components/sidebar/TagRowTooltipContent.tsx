import { useTranslation } from 'react-i18next'
import { Copy } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { toast } from '@/common/components/ui/sonner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { copyText } from '@/features/settings/utils/clipboard'
import { formatVariableValue } from '@/features/variables/utils/variable.utils'
import { typeLabel, type TableTagItem } from '../../utils/tag-table-item.utils'
import type { TagReading } from './TagListRow'

export interface TagRowTooltipContentProps {
  tag: TableTagItem
  reading?: TagReading
}

export function TagRowTooltipContent({ tag, reading }: TagRowTooltipContentProps) {
  const { t } = useTranslation()

  const hasReading = Boolean(reading)
  const isGood = hasReading && /^good/i.test(reading!.quality)
  const isBad = hasReading && /^bad/i.test(reading!.quality)
  const hasValue = hasReading && !isBad && reading!.value !== undefined
  const fullValueText = hasValue ? formatVariableValue(reading!.value, Infinity) : undefined

  const handleCopyValue = async () => {
    if (!hasValue) return
    const raw = typeof reading!.value === 'string' ? reading!.value : fullValueText!
    if (await copyText(raw)) {
      toast.success(t('designer.dataTab.valueCopied'))
    } else {
      toast.error(t('variables.copyFailed'))
    }
  }

  const metaParts = [typeLabel(tag.type), tag.access || 'READ_WRITE', tag.unit].filter(Boolean)

  return (
    <div className="space-y-2 text-xs">
      <div>
        <div className="font-medium text-foreground break-all">{tag.name}</div>
        <div className="text-2xs text-muted-foreground">{metaParts.join(' · ')}</div>
      </div>

      <div className="space-y-1 border-t border-border/60 pt-1.5 text-2xs">
        <div className="flex items-start justify-between gap-3">
          <span className="shrink-0 text-muted-foreground">{t('designer.dataTab.fields.source')}</span>
          <span className="break-all font-mono text-foreground text-right">{tag.source}</span>
        </div>
        {tag.address && (
          <div className="flex items-start justify-between gap-3">
            <span className="shrink-0 text-muted-foreground">{t('designer.dataTab.fields.address')}</span>
            <span className="break-all font-mono text-foreground text-right">{tag.address}</span>
          </div>
        )}
        {tag.externalId && tag.externalId !== tag.address && (
          <div className="flex items-start justify-between gap-3">
            <span className="shrink-0 text-muted-foreground">{t('designer.dataTab.fields.externalId')}</span>
            <span className="break-all font-mono text-foreground text-right">{tag.externalId}</span>
          </div>
        )}
      </div>

      <div className="border-t border-border/60 pt-1.5">
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="text-2xs font-medium text-muted-foreground">{t('designer.dataTab.fields.value')}</span>
          <div className="flex items-center gap-1">
            {hasReading && reading!.quality && (
              <Badge
                variant={isGood ? 'active' : isBad ? 'destructive' : 'secondary'}
                className="h-4 px-1.5 py-0 text-3xs font-medium leading-none"
              >
                {reading!.quality}
              </Badge>
            )}
            {hasValue && (
              <SimpleTooltip content={t('designer.dataTab.copyValue')}>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  className="size-5 text-muted-foreground hover:text-foreground"
                  aria-label={t('designer.dataTab.copyValue')}
                  onClick={() => void handleCopyValue()}
                >
                  <Copy className="size-3" aria-hidden="true" />
                </Button>
              </SimpleTooltip>
            )}
          </div>
        </div>
        {hasValue ? (
          <div
            data-testid="tag-tooltip-value"
            className="max-h-48 select-text overflow-auto rounded bg-muted/40 p-1.5 font-mono text-2xs whitespace-pre-wrap break-all text-foreground"
          >
            {fullValueText}
          </div>
        ) : (
          <div className="text-2xs italic text-muted-foreground">{t('variables.valueUnavailable')}</div>
        )}
      </div>
    </div>
  )
}
